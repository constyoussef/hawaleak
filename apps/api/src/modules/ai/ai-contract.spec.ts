import { existsSync, readFileSync } from 'fs'
import { resolve } from 'path'
import { AI_WIRE_SHAPES } from '@hawaleak/types'

/**
 * Contract test (README: "a CI contract test compares the JSON Schema exported
 * by both sides"). `services/ai/contracts/schema.json` is the JSON Schema of
 * every public wire model, camelCase, written by the FastAPI side. For every
 * model in it, the TypeScript mirror in `packages/types/src/ai` (its
 * `AI_WIRE_SHAPES` table, which the compiler ties to the interfaces) must have
 * the same keys, and must never be looser than the schema about what is
 * required.
 *
 * Rules, per model found in the schema (matched by Pydantic class name):
 *  1. Same set of keys: nothing missing in the mirror, nothing extra.
 *  2. A key the schema requires is required in the mirror.
 *  3. A key the mirror requires but the schema does not is allowed only when
 *     the schema gives it a default (the server always sends it).
 *  4. A model in the schema with no mirror fails, unless listed in
 *     `INTERNAL_ONLY` below.
 * And in the other direction: a mirror that names no model in the schema fails.
 */
const SCHEMA_PATH = process.env.AI_CONTRACT_SCHEMA ?? resolve(__dirname, '../../../../../services/ai/contracts/schema.json')

/** Models that exist in the schema but are not part of the app-facing contract. Keep empty unless justified. */
const INTERNAL_ONLY: readonly string[] = [
  'ErrorBody', // FastAPI's { code, message }: never forwarded; NestJS builds the app's AiErrorBody itself
  'HealthOut', // /healthz, probed by NestJS, never returned to the app
  'ReadyOut', // /readyz, operators only
]

interface JsonSchemaModel {
  properties?: Record<string, { default?: unknown }>
  required?: string[]
}

/** Accepts `{ $defs: {...} }`, `{ definitions: {...} }`, `{ models: {...} }` or a bare `{ Name: schema }` map. */
function modelsOf(doc: Record<string, unknown>): Record<string, JsonSchemaModel> {
  const bag = (doc.$defs ?? doc.definitions ?? doc.models ?? doc) as Record<string, unknown>
  const out: Record<string, JsonSchemaModel> = {}
  for (const [name, v] of Object.entries(bag)) {
    if (v && typeof v === 'object' && 'properties' in v) out[name] = v as JsonSchemaModel
  }
  return out
}

const exists = existsSync(SCHEMA_PATH)
if (!exists) {
  // eslint-disable-next-line no-console
  console.warn(`[ai-contract] SKIPPED: ${SCHEMA_PATH} does not exist yet. It is written by services/ai; run this test again once it lands.`)
}

;(exists ? describe : describe.skip)('AI wire contract: TypeScript mirror vs services/ai JSON Schema', () => {
  const models = exists ? modelsOf(JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'))) : {}
  const byPython = new Map<string, { tsName: string; fields: Record<string, string> }>()
  for (const [tsName, s] of Object.entries(AI_WIRE_SHAPES)) for (const m of s.models) byPython.set(m, { tsName, fields: s.fields })

  it('finds models in the schema file', () => {
    expect(Object.keys(models).length).toBeGreaterThan(0)
  })

  it('every model in the schema has a TypeScript mirror', () => {
    const missing = Object.keys(models).filter((m) => !byPython.has(m) && !INTERNAL_ONLY.includes(m))
    expect({ modelsWithoutMirror: missing }).toEqual({ modelsWithoutMirror: [] })
  })

  it('every TypeScript mirror names a model that is in the schema', () => {
    const stale = Object.entries(AI_WIRE_SHAPES)
      .filter(([, s]) => !s.models.some((m) => m in models))
      .map(([name]) => name)
    expect({ mirrorsWithoutModel: stale }).toEqual({ mirrorsWithoutModel: [] })
  })

  it.each(Object.entries(AI_WIRE_SHAPES).map(([tsName, s]) => [tsName, s] as const))('%s matches its model', (tsName, shape) => {
    const pyName = shape.models.find((m) => m in models)
    if (!pyName) return // reported by the test above
    const schema = models[pyName]
    const props = Object.keys(schema.properties ?? {}).sort()
    const tsKeys = Object.keys(shape.fields).sort()
    expect({ model: pyName, keys: tsKeys }).toEqual({ model: pyName, keys: props })

    const required = new Set(schema.required ?? [])
    for (const [key, kind] of Object.entries(shape.fields)) {
      if (required.has(key)) expect({ model: pyName, key, mirror: kind }).toEqual({ model: pyName, key, mirror: 'required' })
      else if (kind === 'required')
        expect({ model: pyName, key, hasDefault: 'default' in (schema.properties?.[key] ?? {}) }).toEqual({ model: pyName, key, hasDefault: true })
    }
  })
})
