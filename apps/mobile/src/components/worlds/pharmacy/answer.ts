import type { PublicPlace } from '@hawaleak/types'

/** What we know about the answer: some pharmacy is open, every loaded one is known closed, or we cannot tell. */
export type AnswerState = 'open' | 'closed' | 'unknown'

/** At night 24-hour places lead. Applied to one page at a time, so a later page never reshuffles what is already shown. */
export function orderForNight(items: PublicPlace[], night: boolean): PublicPlace[] {
  if (!night) return items
  return [...items.filter((p) => p.isOpen24Hours), ...items.filter((p) => !p.isOpen24Hours)]
}

/**
 * The answer, from the first page only: the first place open now (a 24-hour
 * one first at night); else the first place, as closed (every place has known
 * hours and none is open) or unknown (some place has no hours).
 */
export function pickAnswer(
  firstPage: PublicPlace[],
  night: boolean,
): { place: PublicPlace; state: AnswerState } | null {
  const ordered = orderForNight(firstPage, night)
  const open = ordered.find((p) => p.openStatus?.openNow === true)
  if (open) return { place: open, state: 'open' }
  if (!ordered[0]) return null
  const allKnownClosed = ordered.every((p) => p.openStatus && p.openStatus.openNow === false)
  return { place: ordered[0], state: allKnownClosed ? 'closed' : 'unknown' }
}

/**
 * The sentence above the answer. It only claims what the data supports:
 * "nearest" needs the user's position (without it the server sorts by name),
 * and "none is open" needs known hours and no filter narrowing the list.
 */
export function answerKicker(
  a: { state: AnswerState; is24h: boolean },
  o: { night: boolean; usedLocation: boolean; filtered: boolean },
): string {
  if (a.state === 'open') {
    if (!o.usedLocation) return 'صيدلية فاتحة دلوقتي'
    return o.night && a.is24h ? 'أقرب صيدلية فاتحة 24 ساعة' : 'أقرب صيدلية فاتحة'
  }
  if (a.state === 'closed' && !o.filtered) {
    return o.usedLocation ? 'مفيش صيدلية فاتحة دلوقتي، أقرب واحدة' : 'مفيش صيدلية فاتحة دلوقتي'
  }
  return 'اتصل واتأكد من المواعيد'
}
