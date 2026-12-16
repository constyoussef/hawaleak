import type { PublicPlace, UnitKind } from '@hawaleak/types'
import type { LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from '@/i18n/current'
import { formatText } from '@/i18n/formatText'
import { floorName, formatFloorAr } from '@hawaleak/utils'

/** One line of the profile's "إزاي توصل" block. `text` is the content, `label` what it is. */
export interface AccessRow {
  key: 'building' | 'entrance' | 'floor' | 'landmark' | 'notes'
  icon: 'business-outline' | 'enter-outline' | 'layers-outline' | 'flag-outline' | 'information-circle-outline'
  label: string
  text: string
}


const clean = (...values: (string | null | undefined)[]): string => {
  for (const v of values) {
    const t = v?.trim()
    if (t) return t
  }
  return ''
}

/**
 * What helps someone find the door, in reading order: the building and
 * street, the entrance, the floor and unit, a landmark, then free notes.
 * Rows without content are left out; an empty list means the block is hidden.
 * Arabic text first, the English one only when no Arabic exists.
 */
export function accessRows(place: PublicPlace, locale: LocaleCode = currentLocale()): AccessRow[] {
  const t = formatText(locale).access
  const unitWord = (kind: UnitKind) => t.units[kind] ?? t.units.OTHER
  const rows: AccessRow[] = []
  const b = place.building

  const buildingName = clean(b?.nameAr, b?.name)
  const number = clean(b?.buildingNumber, place.buildingNumber)
  const street = clean(b?.streetAr, b?.street, place.streetAr, place.street)
  const where = [buildingName, number ? t.number({ number }) : '', street].filter(Boolean)
  if (where.length > 0) rows.push({ key: 'building', icon: 'business-outline', label: buildingName ? t.building : t.address, text: where.join(t.join) })

  const entrance = clean(
    place.entrance?.descriptionAr,
    place.entrance?.description,
    place.navigation?.descriptionAr,
    place.navigation?.description,
  )
  if (entrance) rows.push({ key: 'entrance', icon: 'enter-outline', label: t.entrance, text: entrance })

  const floor = !place.floor
    ? ''
    : locale === 'ar'
      ? formatFloorAr(place.floor)
      : floorName(place.floor, locale, (level) =>
          level < 0 ? t.basementLevel({ level: -level }) : t.floorLevel({ level }),
        )
  const unitLabel = clean(place.unit?.label)
  const unit = place.unit && unitLabel ? `${unitWord(place.unit.kind)} ${unitLabel}` : ''
  if (floor || unit) {
    rows.push({ key: 'floor', icon: 'layers-outline', label: floor && unit ? t.floorAndUnit : floor ? t.floor : t.unit, text: [floor, unit].filter(Boolean).join(t.join) })
  }

  const landmark = clean(place.landmarkAr, place.landmark, b?.landmarkAr, b?.landmark)
  if (landmark) rows.push({ key: 'landmark', icon: 'flag-outline', label: t.landmark, text: landmark })

  const notes = clean(place.accessNotesAr, place.accessNotes)
  if (notes) rows.push({ key: 'notes', icon: 'information-circle-outline', label: t.notes, text: notes })

  return rows
}
