import type { AttributeDefinition, AttributeValue, PlaceAttributes } from '@hawaleak/types'

/**
 * Category fields in a staff form (M1.2). The draft keeps input-friendly
 * values (numbers as typed text); `attributesPayload` turns them into what
 * the API takes. The API validates again — these helpers only shape.
 */
export type AttributeDraft = Record<string, boolean | string | string[]>

/** Saved values -> draft (numbers become text for the input). */
export function attributesToDraft(attributes: PlaceAttributes | null | undefined): AttributeDraft {
  const out: AttributeDraft = {}
  for (const [key, v] of Object.entries(attributes ?? {})) {
    out[key] = typeof v === 'number' ? String(v) : v
  }
  return out
}

function normalize(def: AttributeDefinition, v: unknown): AttributeValue | null {
  switch (def.type) {
    case 'BOOL':
      return v === true
    case 'MULTI_CHOICE':
      return Array.isArray(v) && v.length > 0 ? (v as string[]) : null
    case 'NUMBER': {
      if (typeof v === 'number') return Number.isFinite(v) ? v : null
      if (typeof v !== 'string' || !v.trim()) return null
      // Arabic-Indic digits and the Arabic decimal mark are what the keyboard types.
      const latin = v.trim().replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace('\u066b', '.')
      const n = Number(latin)
      return Number.isFinite(n) ? n : null
    }
    default:
      return typeof v === 'string' && v.trim() ? v.trim() : null
  }
}

const same = (a: AttributeValue | null, b: AttributeValue | null) => JSON.stringify(a) === JSON.stringify(b)

/**
 * The `attributes` to send: only fields that differ from `baseline` (null
 * clears one). Unchanged values aren't resent, so an old value that isn't an
 * option survives an edit untouched. For a new place, or after a category
 * change, pass an empty baseline.
 */
export function attributesPayload(
  definitions: AttributeDefinition[],
  baseline: PlaceAttributes | null | undefined,
  draft: AttributeDraft,
): Record<string, AttributeValue | null> {
  const out: Record<string, AttributeValue | null> = {}
  for (const def of definitions) {
    const next = normalize(def, draft[def.key])
    if (!same(normalize(def, baseline?.[def.key]), next)) out[def.key] = next
  }
  return out
}
