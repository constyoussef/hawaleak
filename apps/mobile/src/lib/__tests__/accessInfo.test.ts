import type { PublicPlace } from '@hawaleak/types'
import { accessRows } from '../accessInfo'

const place = (over: object = {}) => ({ id: 'p', ...over }) as unknown as PublicPlace

describe('accessRows', () => {
  it('is empty when nothing helps (the block is hidden)', () => {
    expect(accessRows(place())).toEqual([])
    expect(accessRows(place({ floor: null, unit: null, building: null, landmark: ' ' }))).toEqual([])
  })

  it('orders building, entrance, floor and unit, landmark, notes', () => {
    const rows = accessRows(
      place({
        building: { nameAr: 'برج النور', name: null, streetAr: 'شارع البحر', street: null, buildingNumber: '12 أ', landmark: null, landmarkAr: null },
        entrance: { kind: 'SIDE', descriptionAr: 'الباب الجانبي من الزقاق', description: null, stepFree: null },
        floor: { level: 2, label: 'Second', labelAr: '' },
        unit: { label: '4', kind: 'SHOP' },
        landmarkAr: 'جنب مسجد الرحمن',
        accessNotesAr: 'اضغط الجرس',
      }),
    )
    expect(rows.map((r) => r.key)).toEqual(['building', 'entrance', 'floor', 'landmark', 'notes'])
    expect(rows[0].text).toBe('برج النور، رقم 12 أ، شارع البحر')
    expect(rows[1].text).toBe('الباب الجانبي من الزقاق')
    expect(rows[2].text).toBe('الدور التاني، محل 4')
  })

  it('uses the floor label when set, and works without a building', () => {
    const rows = accessRows(place({ floor: { level: 0, label: 'Mezzanine', labelAr: 'ميزانين' }, streetAr: 'شارع المحطة' }))
    expect(rows.map((r) => [r.key, r.text])).toEqual([
      ['building', 'شارع المحطة'],
      ['floor', 'ميزانين'],
    ])
  })

  it('takes the entrance text from navigation when the detail has none', () => {
    const rows = accessRows(place({ navigation: { lat: 1, lng: 1, kind: 'ENTRANCE', descriptionAr: 'الباب الرئيسي' } }))
    expect(rows).toEqual([expect.objectContaining({ key: 'entrance', text: 'الباب الرئيسي' })])
  })

  it('falls back to English text only when no Arabic exists', () => {
    expect(accessRows(place({ landmark: 'Next to the mosque' }))[0].text).toBe('Next to the mosque')
  })
})
