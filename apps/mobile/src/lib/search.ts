import type { PublicDoctor, PublicPlace } from '@hawaleak/types'

export interface SearchSection {
  key: 'places' | 'offerings'
  title: string
  data: PublicPlace[]
}

/** The doctors block of a search: a short preview, with a link when there are more. */
export interface DoctorSection {
  key: 'doctors'
  title: string
  data: PublicDoctor[]
  more: boolean
}

export type AnySearchSection = SearchSection | DoctorSection

export const SEARCH_DOCTORS_PREVIEW = 5

/**
 * Split flattened browse results into "places" (name / category / district
 * match) and "offered here" (offering match). The server already orders by
 * match strength, so the order inside each section is kept as received.
 * Empty sections are omitted.
 */
export function groupSearchResults(items: PublicPlace[]): SearchSection[] {
  const places: PublicPlace[] = []
  const offerings: PublicPlace[] = []
  for (const item of items) {
    ;(item.match === 'offering' ? offerings : places).push(item)
  }
  const sections: SearchSection[] = []
  if (places.length)
    sections.push({ key: 'places', title: 'أماكن', data: places })
  if (offerings.length)
    sections.push({
      key: 'offerings',
      title: 'أماكن بتقدّمها',
      data: offerings,
    })
  return sections
}

/**
 * Slot a "دكاترة" section between "أماكن" and "أماكن بتقدّمها". Shows up to
 * `max` doctors; `more` is true when the server has more than shown.
 */
export function withDoctorsSection(
  sections: SearchSection[],
  doctors: PublicDoctor[],
  total: number,
  max = SEARCH_DOCTORS_PREVIEW,
): AnySearchSection[] {
  if (doctors.length === 0) return sections
  const section: DoctorSection = {
    key: 'doctors',
    title: 'دكاترة',
    data: doctors.slice(0, max),
    more: total > max || doctors.length > max,
  }
  const at = sections.findIndex((x) => x.key === 'offerings')
  const out: AnySearchSection[] = [...sections]
  out.splice(at === -1 ? out.length : at, 0, section)
  return out
}
