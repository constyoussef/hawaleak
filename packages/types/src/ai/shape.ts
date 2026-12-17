/**
 * Runtime key lists for the wire models, so a contract test can compare the
 * TypeScript mirror with the JSON Schema exported by `services/ai`
 * (`services/ai/contracts/schema.json`). Types are erased at build time;
 * these tables are the part of the mirror a test can read.
 *
 * `shape<T>()` forces every key of `T` to be listed exactly once, so a field
 * added to an interface without a table entry (or a typo) fails to compile.
 */
export type AiFieldKind = 'required' | 'optional'

export interface AiWireShape {
  /** Python model names (Pydantic class names) this shape mirrors. */
  readonly models: readonly string[]
  readonly fields: Readonly<Record<string, AiFieldKind>>
}

type KeysOf<T> = Extract<keyof T, string>

export const shape =
  <T>() =>
  (
    models: readonly string[],
    fields: Record<KeysOf<T>, AiFieldKind>,
  ): AiWireShape => ({ models, fields })
