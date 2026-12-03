import type { PublicPlace } from '@hawaleak/types'

export interface SearchSection {
  key: 'places' | 'offerings'
  title: string
  data: PublicPlace[]
}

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
