import 'reflect-metadata'
import { plainToInstance } from 'class-transformer'
import { validateSync } from 'class-validator'
import { CreatePlaceDto } from './create-place.dto'
import { UpdatePlaceDto } from './update-place.dto'

const base = { name: 'x', lat: 30.7, lng: 31.8 }
const check = (extra: Record<string, unknown>) => {
  const dto = plainToInstance(CreatePlaceDto, { ...base, ...extra })
  return { dto, errors: validateSync(dto, { whitelist: true }) }
}

describe('CreatePlaceDto gpsFix / confirmNotDuplicate (BL2b)', () => {
  it('stays valid without either (older apps)', () => {
    expect(check({}).errors).toHaveLength(0)
  })

  it('accepts a fix with an ISO time or an epoch time', () => {
    const iso = check({ gpsFix: { lat: 30.7, lng: 31.8, accuracyM: 12.4, at: '2026-12-15T10:00:00Z' } })
    expect(iso.errors).toHaveLength(0)
    expect(iso.dto.gpsFix?.at).toBeInstanceOf(Date)
    expect(check({ gpsFix: { lat: 30.7, lng: 31.8, accuracyM: 5, at: 1_781_000_000_000 } }).errors).toHaveLength(0)
  })

  it.each([
    ['lat out of range', { lat: 91, lng: 31.8, accuracyM: 5, at: '2026-12-15T10:00:00Z' }],
    ['negative accuracy', { lat: 30.7, lng: 31.8, accuracyM: -1, at: '2026-12-15T10:00:00Z' }],
    ['accuracy above 5000', { lat: 30.7, lng: 31.8, accuracyM: 6000, at: '2026-12-15T10:00:00Z' }],
    ['bad time', { lat: 30.7, lng: 31.8, accuracyM: 5, at: 'not a date' }],
    ['missing time', { lat: 30.7, lng: 31.8, accuracyM: 5 }],
  ])('rejects a fix with %s', (_name, gpsFix) => {
    expect(check({ gpsFix }).errors.length).toBeGreaterThan(0)
  })

  it('an edit (UpdatePlaceDto) never carries gpsFix or confirmNotDuplicate', () => {
    const dto = plainToInstance(UpdatePlaceDto, {
      name: 'y',
      confirmNotDuplicate: true,
      gpsFix: { lat: 1, lng: 2, accuracyM: 3, at: '2026-12-15T10:00:00Z' },
    })
    const errors = validateSync(dto, { whitelist: true })
    expect(errors).toHaveLength(0)
    expect(dto).not.toHaveProperty('gpsFix')
    expect(dto).not.toHaveProperty('confirmNotDuplicate')
  })
})
