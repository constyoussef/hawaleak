import {
  buildingErrorMessage,
  buildingTitle,
  currentLinkSummary,
  findFloor,
  findUnit,
  floorBodyOf,
  linkBody,
  nearbyCandidates,
  GENERIC_SAVE_ERROR,
  type BuildingFloor,
} from '../buildingLink'

const apiError = (code: string, extra: object = {}) => ({
  response: { data: { code, ...extra } },
})

describe('building error messages', () => {
  it('maps every building and link code to its own Arabic text', () => {
    const codes = [
      'NEARBY_BUILDINGS',
      'BUILDING_NOT_FOUND',
      'BUILDING_ARCHIVED',
      'BUILDING_AREA_MISMATCH',
      'BUILDING_AREA_HAS_PLACES',
      'BUILDING_HAS_PLACES',
      'FLOOR_NOT_IN_BUILDING',
      'FLOOR_IN_USE',
      'UNIT_NOT_IN_BUILDING',
      'UNIT_FLOOR_MISMATCH',
      'ENTRANCE_NOT_IN_BUILDING',
      'LINK_REQUIRES_BUILDING',
    ]
    const texts = codes.map((c) => buildingErrorMessage(apiError(c)))
    expect(texts.every((t) => t !== GENERIC_SAVE_ERROR)).toBe(true)
    expect(new Set(texts).size).toBe(codes.length)
  })
  it('falls back to the generic message for unknown codes and network errors', () => {
    expect(buildingErrorMessage(apiError('SOMETHING_NEW'))).toBe(
      GENERIC_SAVE_ERROR,
    )
    expect(buildingErrorMessage(new Error('Network Error'))).toBe(
      GENERIC_SAVE_ERROR,
    )
    expect(buildingErrorMessage(null)).toBe(GENERIC_SAVE_ERROR)
  })
  it('reads the candidates of a 409 NEARBY_BUILDINGS only', () => {
    const c = [{ id: 'b1', distanceM: 12 }]
    expect(
      nearbyCandidates(apiError('NEARBY_BUILDINGS', { candidates: c })),
    ).toEqual(c)
    expect(nearbyCandidates(apiError('BUILDING_NOT_FOUND'))).toBeNull()
    expect(nearbyCandidates(apiError('NEARBY_BUILDINGS'))).toBeNull()
  })
})

describe('floor choice', () => {
  it('maps chips to level and Arabic label (mezzanine is level 0)', () => {
    expect(floorBodyOf({ kind: 'chip', key: 'B1' })).toMatchObject({
      level: -1,
      labelAr: 'بدروم',
    })
    expect(floorBodyOf({ kind: 'chip', key: 'G' })).toMatchObject({
      level: 0,
      labelAr: 'أرضي',
    })
    expect(floorBodyOf({ kind: 'chip', key: 'M' })).toMatchObject({
      level: 0,
      labelAr: 'ميزانين',
    })
    expect(floorBodyOf({ kind: 'chip', key: '10' })).toMatchObject({
      level: 10,
      labelAr: 'العاشر',
    })
  })
  it('takes a custom label and level, and rejects an incomplete one', () => {
    expect(floorBodyOf({ kind: 'custom', label: 'روف', level: '12' })).toEqual({
      level: 12,
      label: '',
      labelAr: 'روف',
    })
    expect(floorBodyOf({ kind: 'custom', label: 'روف', level: '' })).toBeNull()
    expect(floorBodyOf(null)).toBeNull()
  })
  it('reuses the building floor with the same level and Arabic label, and its unit', () => {
    const floors: BuildingFloor[] = [
      { id: 'f0', level: 0, label: 'Ground', labelAr: 'أرضي', units: [] },
      {
        id: 'f1',
        level: 0,
        label: 'Mezzanine',
        labelAr: 'ميزانين',
        units: [{ id: 'u1', label: 'محل 3', kind: 'SHOP' }],
      },
    ]
    const mezz = findFloor(floors, {
      level: 0,
      label: 'Mezzanine',
      labelAr: 'ميزانين',
    })
    expect(mezz?.id).toBe('f1')
    expect(
      findFloor(floors, { level: 1, label: 'First', labelAr: 'الأول' }),
    ).toBeUndefined()
    expect(findUnit(mezz, ' محل 3 ')?.id).toBe('u1')
    expect(findUnit(mezz, 'محل 4')).toBeUndefined()
  })
})

describe('link payload', () => {
  it('clears what was not chosen and moves the pin only when asked', () => {
    expect(linkBody({ buildingId: 'b', useBuildingPoint: false })).toEqual({
      buildingId: 'b',
      floorId: null,
      unitId: null,
      entranceId: null,
    })
    expect(
      linkBody({
        buildingId: 'b',
        floorId: 'f',
        unitId: 'u',
        entranceId: 'e',
        useBuildingPoint: true,
      }),
    ).toEqual({
      buildingId: 'b',
      floorId: 'f',
      unitId: 'u',
      entranceId: 'e',
      useBuildingPoint: true,
    })
  })
})

describe('labels', () => {
  it('titles a building by name or number, then street', () => {
    expect(
      buildingTitle({
        nameAr: 'برج النور',
        name: null,
        buildingNumber: '5',
        streetAr: 'شارع النصر',
        street: null,
      }),
    ).toBe('برج النور · شارع النصر')
    expect(
      buildingTitle({
        nameAr: null,
        name: null,
        buildingNumber: '12 أ',
        streetAr: null,
        street: null,
      }),
    ).toBe('مبنى 12 أ')
    expect(
      buildingTitle({
        nameAr: null,
        name: null,
        buildingNumber: null,
        streetAr: null,
        street: null,
      }),
    ).toBe('مبنى من غير اسم')
  })
  it('summarises the current link with the shared floor wording', () => {
    const building = {
      nameAr: null,
      name: null,
      buildingNumber: '12',
      streetAr: null,
      street: null,
    }
    expect(
      currentLinkSummary({
        building,
        floor: { level: 1, labelAr: '' },
        unit: { label: 'شقة 5' },
      }),
    ).toBe('دلوقتي: مبنى 12 · الدور الأول · شقة 5')
    expect(currentLinkSummary({ building: null })).toBeUndefined()
  })
})
