import type { PublicPlace, UnitKind } from '@hawaleak/types'
import { formatFloorAr } from '@hawaleak/utils'

/** One line of the profile's "إزاي توصل" block. `text` is the content, `label` what it is. */
export interface AccessRow {
  key: 'building' | 'entrance' | 'floor' | 'landmark' | 'notes'
  icon: 'business-outline' | 'enter-outline' | 'layers-outline' | 'flag-outline' | 'information-circle-outline'
  label: string
  text: string
}

const UNIT_WORD: Record<UnitKind, string> = {
  APARTMENT: 'شقة',
  SHOP: 'محل',
  OFFICE: 'مكتب',
  OTHER: 'وحدة',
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
export function accessRows(place: PublicPlace): AccessRow[] {
  const rows: AccessRow[] = []
  const b = place.building

  const buildingName = clean(b?.nameAr, b?.name)
  const number = clean(b?.buildingNumber, place.buildingNumber)
  const street = clean(b?.streetAr, b?.street, place.streetAr, place.street)
  const where = [buildingName, number ? `رقم ${number}` : '', street].filter(Boolean)
  if (where.length > 0) rows.push({ key: 'building', icon: 'business-outline', label: buildingName ? 'المبنى' : 'العنوان', text: where.join('، ') })

  const entrance = clean(
    place.entrance?.descriptionAr,
    place.entrance?.description,
    place.navigation?.descriptionAr,
    place.navigation?.description,
  )
  if (entrance) rows.push({ key: 'entrance', icon: 'enter-outline', label: 'المدخل', text: entrance })

  const floor = place.floor ? formatFloorAr(place.floor) : ''
  const unitLabel = clean(place.unit?.label)
  const unit = place.unit && unitLabel ? `${UNIT_WORD[place.unit.kind] ?? UNIT_WORD.OTHER} ${unitLabel}` : ''
  if (floor || unit) {
    rows.push({ key: 'floor', icon: 'layers-outline', label: floor && unit ? 'الدور والوحدة' : floor ? 'الدور' : 'الوحدة', text: [floor, unit].filter(Boolean).join('، ') })
  }

  const landmark = clean(place.landmarkAr, place.landmark, b?.landmarkAr, b?.landmark)
  if (landmark) rows.push({ key: 'landmark', icon: 'flag-outline', label: 'علامة مميزة', text: landmark })

  const notes = clean(place.accessNotesAr, place.accessNotes)
  if (notes) rows.push({ key: 'notes', icon: 'information-circle-outline', label: 'ملاحظات الوصول', text: notes })

  return rows
}
