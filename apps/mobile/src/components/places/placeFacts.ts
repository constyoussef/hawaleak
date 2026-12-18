import type { AttributeDefinition, PublicPlace } from '@hawaleak/types'
import type { LocaleCode } from '@hawaleak/i18n'
import { placeCatalogue } from '@/i18n/place'
import type { DetailItem } from './DetailsSection'

/** Internal codes look like `from200to400`: letters, digits and underscores only, no spaces or Arabic. */
const CODE = /^[A-Za-z][A-Za-z0-9_]*$/

/** Turns a stored price code ("under100", "from200to400", "over400") into words; null for any other code. */
function priceCodeLabel(code: string, locale: LocaleCode): string | null {
  const t = placeCatalogue.bind(locale)
  const under = /^under(\d+)$/.exec(code)
  if (under) return t.priceUnder({ n: under[1] })
  const over = /^over(\d+)$/.exec(code)
  if (over) return t.priceOver({ n: over[1] })
  const between = /^from(\d+)to(\d+)$/.exec(code)
  if (between) return t.priceBetween({ from: between[1], to: between[2] })
  return null
}

/**
 * A price field as readable text: the option's label when the value is one of
 * the category's options, a known code in words ("from200to400" -> "200-400ج"),
 * or free text typed in the admin ("50-120ج"). An unknown internal code is
 * never shown. Looks under `key`, then each alias, in the attributes and on
 * the place itself.
 */
export function priceText(
  place: Pick<PublicPlace, 'attributes'>,
  defs: AttributeDefinition[],
  key: string,
  aliases: string[] = [],
  locale: LocaleCode = 'ar',
): string | null {
  const options = defs.find((d) => d.key === key)?.options ?? []
  for (const k of [key, ...aliases]) {
    const raw = place.attributes?.[k] ?? (place as unknown as Record<string, unknown>)[k]
    if (typeof raw !== 'string' || !raw.trim()) continue
    const value = raw.trim()
    const option = options.find((o) => o.value === value)
    if (option) return locale === 'en' ? option.labelEn || option.labelAr : option.labelAr
    if (!CODE.test(value)) return value
    const words = priceCodeLabel(value, locale)
    if (words) return words
  }
  return null
}

/** The facts any category can have as columns on the place: delivers, accepts cards. Only what is true. */
export function commonFactItems(
  place: Pick<PublicPlace, 'hasDelivery' | 'acceptsCards'>,
  t: { delivers: string; acceptsCards: string },
): DetailItem[] {
  return [
    ...(place.hasDelivery ? [{ key: 'delivery', icon: 'bicycle-outline' as const, label: t.delivers }] : []),
    ...(place.acceptsCards ? [{ key: 'cards', icon: 'card-outline' as const, label: t.acceptsCards }] : []),
  ]
}
