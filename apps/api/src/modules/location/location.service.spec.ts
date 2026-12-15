import { ForbiddenException } from '@nestjs/common'
import { UserRole } from '@prisma/client'
import { LocationService } from './location.service'
import { locationProposedSchema } from '@hawaleak/types'

/**
 * The service-level guard: owners (and every account without
 * `location.review`) never reach a decision, whatever the route says. The
 * database behaviour is in location.integration.spec.ts.
 */
describe('LocationService decisions (BL2a)', () => {
  const prisma = {
    locationEvidence: { findUnique: jest.fn(), updateMany: jest.fn() },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
  }
  const service = new LocationService(prisma as never, {} as never, {} as never)
  const target = { type: 'PLACE' as const, id: 'p1' }

  beforeEach(() => jest.clearAllMocks())

  it.each([UserRole.DATA_ENTRY, UserRole.PLACE_OWNER, UserRole.USER])(
    '%s: accept, reject, markDisputed and resolveDispute are 403 before anything is read or written',
    async (role) => {
      const who = { sub: 'u', role }
      await expect(service.accept('e1', { apply: true, verify: true }, who)).rejects.toBeInstanceOf(ForbiddenException)
      await expect(service.reject('e1', 'no', who)).rejects.toBeInstanceOf(ForbiddenException)
      await expect(service.markDisputed(target, 'x', who)).rejects.toBeInstanceOf(ForbiddenException)
      await expect(service.resolveDispute(target, { reason: 'x', verify: true }, who)).rejects.toBeInstanceOf(ForbiddenException)
      expect(prisma.locationEvidence.findUnique).not.toHaveBeenCalled()
      expect(prisma.$transaction).not.toHaveBeenCalled()
    },
  )

  it('submitEvidence refuses a forbidden combination before touching the database', async () => {
    await expect(
      service.submitEvidence({ target, kind: 'ADMIN_CHECK', source: 'ADMIN' }, { sub: 'u', role: UserRole.PLACE_OWNER }),
    ).rejects.toBeInstanceOf(ForbiddenException)
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('rejects an out-of-range point before touching the database', async () => {
    await expect(
      service.submitEvidence({ target, kind: 'ADMIN_CHECK', source: 'ADMIN', lat: 91, lng: 0 }, { sub: 'u', role: UserRole.ADMIN }),
    ).rejects.toMatchObject({ response: { code: 'INVALID_POINT' } })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
})

describe('locationProposedSchema', () => {
  it('accepts every documented key, trims text, and takes null links', () => {
    const ok = locationProposedSchema.safeParse({
      lat: 30.7, lng: 31.8, street: ' Main ', streetAr: 'ش', buildingNumber: '12 أ', landmark: 'l', landmarkAr: 'ل',
      accessNotes: 'a', accessNotesAr: 'ا', buildingId: 'b', floorId: null, unitId: 'u', entranceId: 'e',
    })
    expect(ok.success && ok.data.street).toBe('Main')
  })
  it('rejects unknown keys, a half point, out-of-range points and over-long text', () => {
    for (const bad of [
      { locationStatus: 'VERIFIED' },
      { lat: 30 },
      { lng: 31 },
      { lat: 91, lng: 0 },
      { lat: 0, lng: 181 },
      { street: 'x'.repeat(121) },
      { accessNotes: 'x'.repeat(301) },
      { street: '   ' },
    ])
      expect(locationProposedSchema.safeParse(bad).success).toBe(false)
  })
})
