import type { AttributeDefinition, PublicPlace } from '@hawaleak/types'

const byKey = (defs: AttributeDefinition[], key: string) => defs.find((d) => d.key === key)

/** The labels of the yes/no fields that are true on the place, in the order asked. The words come from the definitions. */
export function trueLabels(
  place: Pick<PublicPlace, 'attributes'>,
  defs: AttributeDefinition[],
  keys: string[],
): { key: string; label: string }[] {
  return keys.flatMap((key) => {
    const def = byKey(defs, key)
    return def && def.type === 'BOOL' && place.attributes?.[key] === true ? [{ key, label: def.labelAr }] : []
  })
}

/** The option labels chosen on a multi-choice field (options that no longer exist are dropped). */
export function chosenLabels(
  place: Pick<PublicPlace, 'attributes'>,
  defs: AttributeDefinition[],
  key: string,
): string[] {
  const def = byKey(defs, key)
  const v = place.attributes?.[key]
  if (!def || !Array.isArray(v)) return []
  return v.flatMap((x) => def.options.find((o) => o.value === x)?.labelAr ?? [])
}

/** One field's definition, by key (undefined when the category has no such field). */
export const definition = byKey

/** A field's definition only when the API accepts it as a filter (it answers 400 for any other). */
export function filterDefinition(defs: AttributeDefinition[], key: string): AttributeDefinition | undefined {
  const d = byKey(defs, key)
  return d?.filterable ? d : undefined
}

/** The label of one option of a choice field ("under15" -> "أقل من 15 دقيقة"); undefined when unset or no longer an option. */
export function optionLabel(
  place: Pick<PublicPlace, 'attributes'>,
  defs: AttributeDefinition[],
  key: string,
): string | undefined {
  const v = place.attributes?.[key]
  return byKey(defs, key)?.options.find((o) => o.value === v)?.labelAr
}

/** Where the place's value sits among the field's options, as { index, count } (options come in the admin's order, so it is a scale such as quiet to loud). */
export function optionRank(
  place: Pick<PublicPlace, 'attributes'>,
  defs: AttributeDefinition[],
  key: string,
): { index: number; count: number } | null {
  const def = byKey(defs, key)
  const index = def ? def.options.findIndex((o) => o.value === place.attributes?.[key]) : -1
  return def && index >= 0 ? { index, count: def.options.length } : null
}

/** Values chosen on a multi-choice field, as option values (for matching against a selected filter). */
export function chosenValues(place: Pick<PublicPlace, 'attributes'>, key: string): string[] {
  const v = place.attributes?.[key]
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
}
