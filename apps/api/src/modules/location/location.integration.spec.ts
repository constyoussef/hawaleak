import { randomUUID } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import {
  AreaStatus,
  LocationStatus,
  PrismaClient,
  type LocationEvidence,
} from '@prisma/client'
import { Pool } from 'pg'
import { fakeAreaService } from '../area/testing'
import { ChangesService } from '../changes/changes.service'
import { PlacesService } from '../places/places.service'
import { LocationQueryService } from './location-query.service'
import { LocationService } from './location.service'
import type { AreaService } from '../area/area.service'
import type { EvidenceService } from '../claims/evidence.service'
import type { PlaceCategoryService } from '../places/place-category.service'
import type { PrismaService } from '../../prisma.service'

/**
 * Location evidence (BL2a, ADR-053) against a REAL Postgres with PostGIS:
 * distances, the dispute rule, accept / reject, the version lock, two
 * reviewers at once, history preservation and the CHECK constraint.
 *
 * Runs only when `TEST_DATABASE_URL` is set (CI sets it). Same guards as
 * place-geo.integration.spec.ts: a local throwaway database only (host
 * `localhost` or `127.0.0.1`, name containing `test`, never `DATABASE_URL`),
 * never reads `.env`. It only creates and deletes its own rows.
 */

const TEST_URL = process.env.TEST_DATABASE_URL
const REQUIRED = process.env.REQUIRE_INTEGRATION_DB === '1'

function assertSafeTestDatabaseUrl(
  raw: string | undefined,
  shared: string | undefined = process.env.DATABASE_URL,
): string {
  if (!raw) throw new Error('TEST_DATABASE_URL is not set')
  const url = new URL(raw)
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:')
    throw new Error('TEST_DATABASE_URL must be a postgres URL')
  if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    throw new Error(
      'refusing to run: TEST_DATABASE_URL must point at localhost or 127.0.0.1',
    )
  }
  for (const key of ['host', 'hostaddr', 'service']) {
    if (url.searchParams.has(key))
      throw new Error(
        `refusing to run: TEST_DATABASE_URL has a "${key}" parameter`,
      )
  }
  if (!/test/i.test(decodeURIComponent(url.pathname.slice(1)))) {
    throw new Error(
      'refusing to run: the test database name must contain "test"',
    )
  }
  if (shared && shared.trim() === raw.trim())
    throw new Error('refusing to run: TEST_DATABASE_URL equals DATABASE_URL')
  return raw
}

const suite = TEST_URL || REQUIRED ? describe : describe.skip

/** Degrees of latitude that are about `m` metres at this latitude (WGS84). */
const dLat = (m: number) => m / 110_852

const codeOf = (e: unknown) =>
  (e as { getResponse?: () => { code?: string } })?.getResponse?.()?.code

suite('BL2a location evidence on a real Postgres with PostGIS', () => {
  jest.setTimeout(90_000)

  const suffix = randomUUID().slice(0, 8)
  // Far from the other integration specs' grids (they share one database and run in parallel).
  const LAT = 35
  const LNG = 29
  let pool: Pool
  let prisma: PrismaClient
  let service: LocationService
  let query: LocationQueryService
  let places: PlacesService
  let areaId: string
  let otherAreaId: string
  let categoryId: string
  const userIds: Record<string, string> = {}
  const placeIds: string[] = []
  const buildingIds: string[] = []
  let spot = 0

  const as = (name: 'admin' | 'staff' | 'owner' | 'user') => ({
    sub: userIds[name],
    role: { admin: 'ADMIN', staff: 'DATA_ENTRY', owner: 'PLACE_OWNER', user: 'USER' }[name] as
      | 'ADMIN'
      | 'DATA_ENTRY'
      | 'PLACE_OWNER'
      | 'USER',
  })
  const admin = () => as('admin')

  /** A place on its own spot of the grid, so nothing else is nearby. */
  const makePlace = async (extra: Record<string, unknown> = {}) => {
    spot += 1
    const row = await prisma.place.create({
      data: {
        name: `Loc ${suffix}`,
        categoryId,
        areaId,
        lat: LAT + spot * 0.01,
        lng: LNG,
        ...extra,
      },
    })
    placeIds.push(row.id)
    return row
  }
  const makeBuilding = async (extra: Record<string, unknown> = {}) => {
    spot += 1
    const b = await prisma.building.create({
      data: { areaId, lat: LAT + spot * 0.01, lng: LNG, ...extra },
    })
    buildingIds.push(b.id)
    return b
  }
  const place = (id: string) => prisma.place.findUniqueOrThrow({ where: { id } })
  const ev = (id: string) =>
    prisma.locationEvidence.findUniqueOrThrow({ where: { id } })

  /** GPS-at-door evidence `m` metres north of the place's pin. */
  const gps = (
    p: { id: string; lat: number; lng: number },
    m: number,
    kind: 'FIELD_GPS_AT_DOOR' | 'OWNER_PIN' = 'FIELD_GPS_AT_DOOR',
  ) =>
    service.submitEvidence(
      {
        target: { type: 'PLACE', id: p.id },
        kind,
        source: kind === 'OWNER_PIN' ? 'OWNER' : 'COLLECTOR',
        lat: p.lat + dLat(m),
        lng: p.lng,
        accuracyM: 7,
      },
      kind === 'OWNER_PIN' ? as('owner') : as('staff'),
    )

  beforeAll(async () => {
    const url = assertSafeTestDatabaseUrl(TEST_URL)
    pool = new Pool({ connectionString: url, max: 8 })
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
    const area = (slug: string, lat: number) =>
      prisma.area.create({
        data: {
          slug: `${slug}-${suffix}`,
          slugAr: `${slug}-ar-${suffix}`,
          nameAr: 'منطقة',
          nameEn: 'Area',
          lat,
          lng: LNG,
          radiusKm: 100,
          status: AreaStatus.LIVE,
        },
        select: { id: true },
      })
    areaId = (await area('loc', LAT)).id
    otherAreaId = (await area('loc2', LAT + 5)).id
    categoryId = (
      await prisma.category.create({
        data: {
          slug: `loc-cat-${suffix}`,
          nameAr: 'ت',
          nameEn: 'T',
          pluralAr: 'ت',
          pluralEn: 'Ts',
          icon: 'help',
          colorKey: 'teal',
        },
        select: { id: true },
      })
    ).id
    for (const [name, role] of [
      ['admin', 'ADMIN'],
      ['staff', 'DATA_ENTRY'],
      ['owner', 'PLACE_OWNER'],
      ['user', 'USER'],
    ] as const) {
      userIds[name] = (
        await prisma.user.create({
          data: { email: `loc-${name}-${suffix}@example.test`, password: 'x', role },
          select: { id: true },
        })
      ).id
    }
    const areas = fakeAreaService()
    areas.areaForPlace.mockResolvedValue(areaId)
    areas.containing.mockResolvedValue(areaId)
    const changes = new ChangesService(prisma as unknown as PrismaService)
    service = new LocationService(
      prisma as unknown as PrismaService,
      changes,
      areas as unknown as AreaService,
    )
    query = new LocationQueryService(prisma as unknown as PrismaService, {
      signedViewUrl: jest.fn(),
    } as unknown as EvidenceService)
    places = new PlacesService(
      prisma as unknown as PrismaService,
      areas as unknown as AreaService,
      {} as PlaceCategoryService,
      changes,
      service,
    )
  })

  afterAll(async () => {
    if (!prisma) return // the guard refused: nothing was created
    try {
      await prisma.place.deleteMany({ where: { id: { in: placeIds } } })
      await prisma.auditEvent.deleteMany({
        where: {
          OR: [
            { actorId: { in: Object.values(userIds) } },
            { entityId: { in: buildingIds } },
          ],
        },
      })
      await prisma.building.deleteMany({ where: { id: { in: buildingIds } } })
      await prisma.user.deleteMany({ where: { id: { in: Object.values(userIds) } } })
      if (categoryId) await prisma.category.deleteMany({ where: { id: categoryId } })
      await prisma.area.deleteMany({ where: { id: { in: [areaId, otherAreaId].filter(Boolean) } } })
    } finally {
      await prisma.$disconnect()
    }
  })

  describe('submitEvidence', () => {
    it('stores the PostGIS distance and the base version, and an UNVERIFIED place becomes PENDING (logged with the evidence, never the version)', async () => {
      const p = await makePlace()
      const e = await gps(p, 30)
      expect(e.distanceFromPinM).toBeGreaterThanOrEqual(29)
      expect(e.distanceFromPinM).toBeLessThanOrEqual(31)
      expect(e.baseVersion).toBe(0)
      expect(e.status).toBe('PENDING')
      expect(e.submittedById).toBe(userIds.staff)
      expect((await place(p.id)).locationStatus).toBe('PENDING')
      const rows = await prisma.placeChange.findMany({ where: { placeId: p.id } })
      expect(rows.map((r) => r.field)).toEqual(['locationStatus'])
      expect(rows[0]).toMatchObject({ evidenceId: e.id, newValue: 'PENDING', source: 'SYSTEM' })
      expect((await place(p.id)).locationVersion).toBe(0)
    })

    it('a VERIFIED pin is disputed by door or owner evidence 51 m away, not 49 m away; other kinds never dispute', async () => {
      const verify = async () =>
        makePlace({ locationStatus: 'VERIFIED', locationVerifiedAt: new Date(), locationVerifiedById: userIds.admin })
      const near = await verify()
      const e49 = await gps(near, 49)
      expect(e49.distanceFromPinM).toBe(49)
      expect((await place(near.id)).locationStatus).toBe('VERIFIED')

      const far = await verify()
      const e51 = await gps(far, 51)
      expect(e51.distanceFromPinM).toBe(51)
      const after = await place(far.id)
      expect(after.locationStatus).toBe('DISPUTED')
      expect(after.locationVerifiedAt).toBeNull()
      expect(after.locationVerifiedById).toBeNull()
      const change = await prisma.placeChange.findFirstOrThrow({
        where: { placeId: far.id, field: 'locationStatus' },
      })
      expect(change).toMatchObject({ reason: 'auto: evidence 51 m away', evidenceId: e51.id, oldValue: 'VERIFIED', newValue: 'DISPUTED' })

      const owner = await verify()
      await gps(owner, 51, 'OWNER_PIN')
      expect((await place(owner.id)).locationStatus).toBe('DISPUTED')

      const photo = await verify()
      await service.submitEvidence(
        { target: { type: 'PLACE', id: photo.id }, kind: 'STOREFRONT_PHOTO', source: 'COLLECTOR', lat: photo.lat + dLat(500), lng: photo.lng },
        as('staff'),
      )
      expect((await place(photo.id)).locationStatus).toBe('VERIFIED')
    })

    it('each kind / source / actor combination: the allowed ones work, the others are 403 and write nothing', async () => {
      const p = await makePlace()
      const b = await makeBuilding()
      const target = { type: 'PLACE' as const, id: p.id }
      const forbidden = async (input: Parameters<LocationService['submitEvidence']>[0], actor: Parameters<LocationService['submitEvidence']>[1]) =>
        expect(service.submitEvidence(input, actor)).rejects.toMatchObject({ status: 403 })
      await forbidden({ target, kind: 'ADMIN_CHECK', source: 'COLLECTOR' }, as('staff'))
      await forbidden({ target, kind: 'OWNER_PIN', source: 'OWNER', lat: 35, lng: 29 }, as('staff')) // data entry as owner
      await forbidden({ target, kind: 'OWNER_PIN', source: 'OWNER', lat: 35, lng: 29 }, as('user'))
      await forbidden({ target, kind: 'ADMIN_CHECK', source: 'ADMIN' }, as('staff'))
      await forbidden({ target, kind: 'CORRECTION_REPORT', source: 'COMMUNITY', lat: 35, lng: 29 }, as('admin')) // no account
      await forbidden({ target, kind: 'OWNER_PIN', source: 'COMMUNITY', lat: 35, lng: 29 }, null)
      await forbidden({ target: { type: 'BUILDING', id: b.id }, kind: 'OWNER_PIN', source: 'OWNER', lat: 35, lng: 29 }, as('owner'))
      await forbidden({ target, kind: 'FIELD_GPS_AT_DOOR', source: 'COLLECTOR', lat: 35, lng: 29 }, null)
      expect(await prisma.locationEvidence.count({ where: { OR: [{ placeId: p.id }, { buildingId: b.id }] } })).toBe(0)

      await service.submitEvidence({ target, kind: 'ADMIN_CHECK', source: 'ADMIN' }, as('admin'))
      await service.submitEvidence({ target, kind: 'PHONE_CONFIRMATION', source: 'COLLECTOR' }, as('staff'))
      await service.submitEvidence({ target, kind: 'CLAIM_PHOTO', source: 'OWNER', photoKey: 'evidence/x/y.jpg' }, as('owner'))
      await service.submitEvidence({ target, kind: 'CORRECTION_REPORT', source: 'COMMUNITY', lat: p.lat, lng: p.lng }, null)
      await service.submitEvidence({ target: { type: 'BUILDING', id: b.id }, kind: 'FIELD_GPS_AT_DOOR', source: 'COLLECTOR', lat: b.lat, lng: b.lng }, as('staff'))
      expect(await prisma.locationEvidence.count({ where: { placeId: p.id } })).toBe(4)
    })

    it('rejects a point kind without a point, a half point, an unknown proposal key and a field the target cannot take', async () => {
      const p = await makePlace()
      const entrance = await prisma.buildingEntrance.create({ data: { buildingId: (await makeBuilding()).id, lat: LAT, lng: LNG } })
      const target = { type: 'PLACE' as const, id: p.id }
      await expect(service.submitEvidence({ target, kind: 'FIELD_GPS_AT_DOOR', source: 'COLLECTOR' }, as('staff'))).rejects.toMatchObject({ response: { code: 'EVIDENCE_POINT_REQUIRED' } })
      await expect(service.submitEvidence({ target, kind: 'ADMIN_CHECK', source: 'ADMIN', lat: 30 }, as('admin'))).rejects.toMatchObject({ response: { code: 'INVALID_POINT' } })
      await expect(service.submitEvidence({ target, kind: 'ADMIN_CHECK', source: 'ADMIN', proposed: { locationStatus: 'VERIFIED' } }, as('admin'))).rejects.toMatchObject({ response: { code: 'INVALID_PROPOSAL' } })
      await expect(
        service.submitEvidence({ target: { type: 'ENTRANCE', id: entrance.id }, kind: 'ADMIN_CHECK', source: 'ADMIN', proposed: { street: 'x' } }, as('admin')),
      ).rejects.toMatchObject({ response: { code: 'PROPOSAL_FIELD_NOT_APPLICABLE' } })
      expect(await prisma.locationEvidence.count({ where: { OR: [{ placeId: p.id }, { entranceId: entrance.id }] } })).toBe(0)
    })

    it('404 for a target that does not exist', async () => {
      await expect(
        service.submitEvidence({ target: { type: 'PLACE', id: 'nope' }, kind: 'ADMIN_CHECK', source: 'ADMIN' }, as('admin')),
      ).rejects.toMatchObject({ status: 404 })
    })
  })

  describe('accept', () => {
    it('apply + verify: the pin moves (source, accuracy, version), the place ends VERIFIED by the reviewer, and the change rows carry reason, approver and evidence', async () => {
      const p = await makePlace()
      const e = await gps(p, 30)
      const out = await service.accept(e.id, { apply: true, verify: true, reason: 'checked on site' }, admin())
      const after = await place(p.id)
      expect(after.lat).toBeCloseTo(e.lat as number, 9)
      expect(after).toMatchObject({
        locationSource: 'FIELD_GPS',
        locationAccuracyM: 7,
        locationVersion: 1,
        locationStatus: 'VERIFIED',
        locationVerifiedById: userIds.admin,
      })
      expect(after.locationVerifiedAt).toBeInstanceOf(Date)
      expect(out.target).toMatchObject({ locationStatus: 'VERIFIED', locationVersion: 1 })
      expect(await ev(e.id)).toMatchObject({ status: 'ACCEPTED', reviewedById: userIds.admin, decisionReason: 'checked on site' })
      const rows = await prisma.placeChange.findMany({ where: { placeId: p.id, evidenceId: e.id, approvedById: { not: null } } })
      expect(rows.map((r) => r.field)).toEqual(expect.arrayContaining(['lat', 'locationSource', 'locationAccuracyM', 'locationStatus', 'locationVerifiedById']))
      for (const r of rows) expect(r).toMatchObject({ reason: 'checked on site', approvedById: userIds.admin })
      expect(rows.some((r) => r.field === 'locationVersion')).toBe(false)
    })

    it('a move plus verify on an already VERIFIED pin still ends VERIFIED, with the new reviewer and date', async () => {
      const old = new Date('2026-01-01T00:00:00Z')
      const p = await makePlace({ locationStatus: 'VERIFIED', locationVerifiedAt: old, locationVerifiedById: userIds.staff })
      const e = await gps(p, 20) // within 50 m: not disputed
      expect((await place(p.id)).locationStatus).toBe('VERIFIED')
      await service.accept(e.id, { apply: true, verify: true }, admin())
      const after = await place(p.id)
      expect(after.locationStatus).toBe('VERIFIED')
      expect(after.locationVerifiedById).toBe(userIds.admin)
      expect(after.locationVerifiedAt!.getTime()).toBeGreaterThan(old.getTime())
      expect(after.locationVersion).toBe(1)
    })

    it('a move without verify resets a VERIFIED pin to UNVERIFIED (BL1.4 rule)', async () => {
      const p = await makePlace({ locationStatus: 'VERIFIED', locationVerifiedAt: new Date(), locationVerifiedById: userIds.staff })
      const e = await gps(p, 20)
      await service.accept(e.id, { apply: true, verify: false }, admin())
      const after = await place(p.id)
      expect(after).toMatchObject({ locationStatus: 'UNVERIFIED', locationVerifiedById: null, locationVerifiedAt: null, locationVersion: 1 })
    })

    it('verify-only: nothing moves, the version stays, the status is VERIFIED and logged', async () => {
      const p = await makePlace()
      const e = await gps(p, 30)
      await service.accept(e.id, { apply: false, verify: true }, admin())
      const after = await place(p.id)
      expect(after).toMatchObject({ lat: p.lat, lng: p.lng, locationVersion: 0, locationStatus: 'VERIFIED', locationVerifiedById: userIds.admin })
      const fields = (await prisma.placeChange.findMany({ where: { placeId: p.id, evidenceId: e.id } })).map((r) => r.field)
      expect(fields).toEqual(expect.arrayContaining(['locationStatus', 'locationVerifiedAt', 'locationVerifiedById']))
      expect(fields).not.toContain('lat')
    })

    it('a move without verify leaves PENDING / DISPUTED only when nothing else is pending; with others pending it stays', async () => {
      const a = await makePlace()
      const e1 = await gps(a, 30)
      await service.accept(e1.id, { apply: true, verify: false }, admin())
      expect((await place(a.id)).locationStatus).toBe('UNVERIFIED')

      const b = await makePlace()
      const e2 = await gps(b, 30)
      const doc = await service.submitEvidence({ target: { type: 'PLACE', id: b.id }, kind: 'PHONE_CONFIRMATION', source: 'COLLECTOR' }, as('staff'))
      await service.accept(e2.id, { apply: true, verify: false }, admin())
      expect((await place(b.id)).locationStatus).toBe('PENDING') // the phone confirmation still waits
      expect((await ev(doc.id)).status).toBe('PENDING') // no point: not superseded

      const c = await makePlace({ locationStatus: 'VERIFIED', locationVerifiedAt: new Date() })
      const e3 = await gps(c, 80) // disputes
      expect((await place(c.id)).locationStatus).toBe('DISPUTED')
      await service.accept(e3.id, { apply: true, verify: false }, admin())
      expect((await place(c.id)).locationStatus).toBe('UNVERIFIED')
    })

    it('moving the pin supersedes the other pending point evidence for the target', async () => {
      const p = await makePlace()
      const e1 = await gps(p, 30)
      const e2 = await gps(p, 40)
      const e3 = await gps(p, 60, 'OWNER_PIN')
      await service.accept(e2.id, { apply: true, verify: false }, admin())
      expect(await ev(e1.id)).toMatchObject({ status: 'SUPERSEDED', decisionReason: `superseded by ${e2.id}` })
      expect((await ev(e3.id)).status).toBe('SUPERSEDED')
      expect((await ev(e2.id)).status).toBe('ACCEPTED')
    })

    it('a second decision on the same evidence is 409 EVIDENCE_ALREADY_DECIDED', async () => {
      const p = await makePlace()
      const e = await gps(p, 30)
      await service.accept(e.id, { apply: false, verify: false }, admin())
      await expect(service.accept(e.id, { apply: true, verify: true }, admin())).rejects.toMatchObject({ response: { code: 'EVIDENCE_ALREADY_DECIDED' } })
      await expect(service.reject(e.id, 'late', admin())).rejects.toMatchObject({ response: { code: 'EVIDENCE_ALREADY_DECIDED' } })
    })

    it('a proposal for another area linked to a building is a 400 BUILDING_AREA_MISMATCH and everything rolls back', async () => {
      const wrong = await prisma.building.create({ data: { areaId: otherAreaId, lat: LAT + 5, lng: LNG } })
      buildingIds.push(wrong.id)
      const p = await makePlace()
      const e = await service.submitEvidence(
        { target: { type: 'PLACE', id: p.id }, kind: 'ADMIN_CHECK', source: 'ADMIN', proposed: { buildingId: wrong.id } },
        admin(),
      )
      await expect(service.accept(e.id, { apply: true, verify: true }, admin())).rejects.toMatchObject({ response: { code: 'BUILDING_AREA_MISMATCH' } })
      expect((await ev(e.id)).status).toBe('PENDING')
      expect(await place(p.id)).toMatchObject({ buildingId: null, locationVersion: 0 })
    })

    it('a proposal with a building, entrance and address applies through the link rules', async () => {
      const b = await makeBuilding()
      const door = await prisma.buildingEntrance.create({ data: { buildingId: b.id, lat: b.lat, lng: b.lng } })
      const p = await makePlace()
      const e = await service.submitEvidence(
        {
          target: { type: 'PLACE', id: p.id },
          kind: 'OWNER_PIN',
          source: 'OWNER',
          lat: p.lat,
          lng: p.lng,
          proposed: { buildingId: b.id, entranceId: door.id, street: 'Main st' },
        },
        as('owner'),
      )
      await service.accept(e.id, { apply: true, verify: false }, admin())
      expect(await place(p.id)).toMatchObject({ buildingId: b.id, entranceId: door.id, street: 'Main st', locationVersion: 1 })
      // The same pin: the source only changes when the point moves.
      expect((await place(p.id)).locationSource).toBe('LEGACY')
    })
  })

  describe('reject', () => {
    it('needs a reason; returns a lone PENDING target to UNVERIFIED, and keeps PENDING while other evidence waits', async () => {
      const p = await makePlace()
      const e1 = await gps(p, 30)
      await expect(service.reject(e1.id, '  ', admin())).rejects.toMatchObject({ response: { code: 'REASON_REQUIRED' } })
      await expect(service.reject(e1.id, 'x'.repeat(501), admin())).rejects.toMatchObject({ response: { code: 'REASON_REQUIRED' } })
      const e2 = await gps(p, 40)
      await service.reject(e1.id, 'wrong shop', admin())
      expect(await ev(e1.id)).toMatchObject({ status: 'REJECTED', decisionReason: 'wrong shop', reviewedById: userIds.admin })
      expect((await place(p.id)).locationStatus).toBe('PENDING')
      await service.reject(e2.id, 'also wrong', admin())
      expect((await place(p.id)).locationStatus).toBe('UNVERIFIED')
      const row = await prisma.placeChange.findFirstOrThrow({ where: { placeId: p.id, evidenceId: e2.id } })
      expect(row).toMatchObject({ reason: 'also wrong', approvedById: userIds.admin, newValue: 'UNVERIFIED' })
    })
  })

  describe('history preservation', () => {
    const CONTENT: (keyof LocationEvidence)[] = [
      'id', 'targetType', 'placeId', 'buildingId', 'entranceId', 'kind', 'source', 'submittedById',
      'lat', 'lng', 'accuracyM', 'capturedAt', 'createdAt', 'photoKey', 'photoUrl', 'photoDeletedAt',
      'proposed', 'baseVersion', 'checks', 'distanceFromPinM', 'correctionId',
    ]
    const content = (e: LocationEvidence) => Object.fromEntries(CONTENT.map((k) => [k, e[k]]))

    it('accept, reject and supersede change only status and review columns, column by column; no delete route exists', async () => {
      const p = await makePlace()
      const e1 = await gps(p, 30)
      const e2 = await gps(p, 40)
      const e3 = await service.submitEvidence(
        { target: { type: 'PLACE', id: p.id }, kind: 'PHONE_CONFIRMATION', source: 'COLLECTOR', checks: { hasPhone: true } },
        as('staff'),
      )
      const before = [e1, e2, e3].map(content)
      await service.accept(e1.id, { apply: true, verify: true }, admin()) // e2 superseded
      await service.reject(e3.id, 'no', admin())
      const after = await Promise.all([e1, e2, e3].map((e) => ev(e.id)))
      expect(after.map(content)).toEqual(before)
      expect(after.map((e) => e.status)).toEqual(['ACCEPTED', 'SUPERSEDED', 'REJECTED'])
      // The review columns are the only others.
      const REVIEW = ['status', 'reviewedById', 'reviewedAt', 'decisionReason']
      for (const e of after) expect(Object.keys(e).sort()).toEqual([...CONTENT, ...REVIEW].sort())
    })

    it('direct staff moves leave an ACCEPTED evidence row (ADMIN_CHECK, or FIELD_GPS_AT_DOOR with accuracy) and the version moves with it', async () => {
      const p = await makePlace()
      await places.update(p.id, { lat: p.lat + dLat(30) }, { id: userIds.admin, role: 'ADMIN', source: 'STAFF' })
      await places.update(p.id, { lat: p.lat + dLat(60), fieldCollected: true, accuracyM: 9 }, { id: userIds.staff, role: 'DATA_ENTRY', source: 'COLLECTOR' })
      await places.update(p.id, { name: 'renamed' }, { id: userIds.admin, role: 'ADMIN', source: 'STAFF' })
      const rows = await prisma.locationEvidence.findMany({ where: { placeId: p.id }, orderBy: { createdAt: 'asc' } })
      expect(rows).toHaveLength(2)
      expect(rows[0]).toMatchObject({ kind: 'ADMIN_CHECK', source: 'ADMIN', status: 'ACCEPTED', reviewedById: userIds.admin, baseVersion: 0, accuracyM: null })
      expect(rows[0].distanceFromPinM).toBeGreaterThanOrEqual(29)
      expect(rows[1]).toMatchObject({ kind: 'FIELD_GPS_AT_DOOR', source: 'COLLECTOR', status: 'ACCEPTED', reviewedById: userIds.staff, baseVersion: 1, accuracyM: 9 })
      expect((await place(p.id)).locationVersion).toBe(2)
    })

    it('locationVersion is never in the change log', async () => {
      const p = await makePlace()
      const e = await gps(p, 30)
      await service.accept(e.id, { apply: true, verify: true }, admin())
      await places.update(p.id, { lat: p.lat + dLat(90) }, { id: userIds.admin, role: 'ADMIN', source: 'STAFF' })
      const fields = (await prisma.placeChange.findMany({ where: { placeId: p.id } })).map((r) => r.field)
      expect(fields).not.toContain('locationVersion')
    })
  })

  describe('stale and concurrent evidence', () => {
    it('evidence sent before a direct staff move is 409 STALE_EVIDENCE on accept, with nothing written and the evidence still PENDING', async () => {
      const p = await makePlace()
      const e = await gps(p, 30)
      await places.update(p.id, { lat: p.lat + dLat(100) }, { id: userIds.admin, role: 'ADMIN', source: 'STAFF' })
      const moved = await place(p.id)
      const changesBefore = await prisma.placeChange.count({ where: { placeId: p.id } })
      await expect(service.accept(e.id, { apply: true, verify: true }, admin())).rejects.toMatchObject({ response: { code: 'STALE_EVIDENCE' } })
      expect((await ev(e.id)).status).toBe('PENDING')
      expect(await place(p.id)).toMatchObject({ lat: moved.lat, locationVersion: moved.locationVersion, locationStatus: moved.locationStatus })
      expect(await prisma.placeChange.count({ where: { placeId: p.id } })).toBe(changesBefore)
      // The detail says so, so the queue can offer a re-check.
      const detail = await query.get(e.id, userIds.admin)
      expect(detail.stale).toBe(true)
      expect(detail).not.toHaveProperty('photoKey')
    })

    it('verify-only on stale evidence is 409 STALE_EVIDENCE with nothing written; a no-op accept or a reject still works', async () => {
      const p = await makePlace()
      const e = await gps(p, 30)
      await places.update(p.id, { lat: p.lat + dLat(100) }, { id: userIds.admin, role: 'ADMIN', source: 'STAFF' })
      const before = await place(p.id)
      const changesBefore = await prisma.placeChange.count({ where: { placeId: p.id } })
      await expect(service.accept(e.id, { apply: false, verify: true }, admin())).rejects.toMatchObject({ response: { code: 'STALE_EVIDENCE' } })
      expect((await ev(e.id)).status).toBe('PENDING')
      expect(await place(p.id)).toEqual(before)
      expect(await prisma.placeChange.count({ where: { placeId: p.id } })).toBe(changesBefore)
      // Neither apply nor verify: allowed, and the lone PENDING place goes back to UNVERIFIED.
      await service.accept(e.id, { apply: false, verify: false }, admin())
      expect((await ev(e.id)).status).toBe('ACCEPTED')
      expect((await place(p.id)).locationStatus).toBe('UNVERIFIED')
      const r = await makePlace()
      const e2 = await gps(r, 30)
      await places.update(r.id, { lat: r.lat + dLat(100) }, { id: userIds.admin, role: 'ADMIN', source: 'STAFF' })
      await service.reject(e2.id, 'stale', admin())
      expect((await ev(e2.id)).status).toBe('REJECTED')
    })

    it('never leaves a place stuck PENDING: the last pending evidence decided (accept without move, reject, supersede) returns it to UNVERIFIED, logged; with another pending it stays', async () => {
      const a = await makePlace()
      const a1 = await gps(a, 30)
      await service.accept(a1.id, { apply: false, verify: false, reason: 'seen, no change' }, admin())
      expect((await place(a.id)).locationStatus).toBe('UNVERIFIED')
      expect(await prisma.placeChange.findFirst({ where: { placeId: a.id, evidenceId: a1.id, field: 'locationStatus', newValue: { equals: 'UNVERIFIED' } } })).toMatchObject({ reason: 'seen, no change', approvedById: userIds.admin })

      const b = await makePlace()
      const b1 = await gps(b, 30)
      const b2 = await gps(b, 40)
      await service.reject(b1.id, 'no', admin())
      expect((await place(b.id)).locationStatus).toBe('PENDING')
      await service.reject(b2.id, 'no', admin())
      expect((await place(b.id)).locationStatus).toBe('UNVERIFIED')

      const c = await makePlace()
      const c1 = await gps(c, 30)
      await gps(c, 40) // superseded by the accept below
      await service.accept(c1.id, { apply: true, verify: false }, admin())
      expect((await place(c.id)).locationStatus).toBe('UNVERIFIED')
      expect(await prisma.locationEvidence.count({ where: { placeId: c.id, status: 'PENDING' } })).toBe(0)
    })

    it('two reviewers accepting the same evidence at once: one wins, the other is 409 EVIDENCE_ALREADY_DECIDED', async () => {
      const p = await makePlace()
      const e = await gps(p, 30)
      const results = await Promise.allSettled([
        service.accept(e.id, { apply: true, verify: true }, admin()),
        service.accept(e.id, { apply: true, verify: true }, admin()),
      ])
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
      const lost = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
      expect(codeOf(lost.reason)).toBe('EVIDENCE_ALREADY_DECIDED')
      expect((await place(p.id)).locationVersion).toBe(1)
    })

    it('two different evidence rows accepted at once on one target: one wins, the other is 409 STALE_EVIDENCE and stays PENDING', async () => {
      const p = await makePlace()
      const point = await gps(p, 30)
      const text = await service.submitEvidence(
        { target: { type: 'PLACE', id: p.id }, kind: 'ADMIN_CHECK', source: 'ADMIN', proposed: { street: 'Concurrent st' } },
        admin(),
      )
      const results = await Promise.allSettled([
        service.accept(point.id, { apply: true, verify: false }, admin()),
        service.accept(text.id, { apply: true, verify: false }, admin()),
      ])
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
      const lost = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
      expect(codeOf(lost.reason)).toBe('STALE_EVIDENCE')
      const statuses = [(await ev(point.id)).status, (await ev(text.id)).status].sort()
      expect(statuses).toEqual(['ACCEPTED', 'PENDING'])
      expect((await place(p.id)).locationVersion).toBe(1)
    })
  })

  describe('dispute and resolve', () => {
    it('markDisputed and resolveDispute change the status with a logged reason; a place logs PlaceChange rows', async () => {
      const p = await makePlace({ locationStatus: 'VERIFIED', locationVerifiedAt: new Date(), locationVerifiedById: userIds.staff })
      await service.markDisputed({ type: 'PLACE', id: p.id }, 'customers report a different spot', admin())
      expect(await place(p.id)).toMatchObject({ locationStatus: 'DISPUTED', locationVerifiedAt: null, locationVerifiedById: null })
      await expect(service.markDisputed({ type: 'PLACE', id: p.id }, 'again', admin())).rejects.toMatchObject({ response: { code: 'ALREADY_DISPUTED' } })
      await service.resolveDispute({ type: 'PLACE', id: p.id }, { reason: 'visited, the pin is right', verify: true }, admin())
      expect(await place(p.id)).toMatchObject({ locationStatus: 'VERIFIED', locationVerifiedById: userIds.admin })
      await expect(service.resolveDispute({ type: 'PLACE', id: p.id }, { reason: 'x', verify: false }, admin())).rejects.toMatchObject({ response: { code: 'NOT_DISPUTED' } })
      const rows = await prisma.placeChange.findMany({ where: { placeId: p.id, field: 'locationStatus' }, orderBy: { createdAt: 'asc' } })
      expect(rows.map((r) => [r.newValue, r.reason, r.approvedById])).toEqual([
        ['DISPUTED', 'customers report a different spot', userIds.admin],
        ['VERIFIED', 'visited, the pin is right', userIds.admin],
      ])
      expect(await service.resolveDispute({ type: 'PLACE', id: p.id }, { reason: 'x', verify: false }, admin()).catch(() => 'no')).toBe('no')
      expect((await place(p.id)).locationVersion).toBe(0)
    })
  })

  describe('building and entrance targets', () => {
    it('evidence moves and verifies a building and an entrance; each decision is an AuditEvent with reason, approver and evidence', async () => {
      const b = await makeBuilding()
      const door = await prisma.buildingEntrance.create({ data: { buildingId: b.id, lat: b.lat, lng: b.lng } })
      const eb = await service.submitEvidence(
        { target: { type: 'BUILDING', id: b.id }, kind: 'FIELD_GPS_AT_DOOR', source: 'COLLECTOR', lat: b.lat + dLat(25), lng: b.lng, accuracyM: 6 },
        as('staff'),
      )
      expect(eb.distanceFromPinM).toBeGreaterThanOrEqual(24)
      expect((await prisma.building.findUniqueOrThrow({ where: { id: b.id } })).locationStatus).toBe('PENDING')
      await service.accept(eb.id, { apply: true, verify: true, reason: 'building ok' }, admin())
      expect(await prisma.building.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({
        locationSource: 'FIELD_GPS',
        locationAccuracyM: 6,
        locationVersion: 1,
        locationStatus: 'VERIFIED',
        locationVerifiedById: userIds.admin,
      })
      const audits = await prisma.auditEvent.findMany({ where: { entityId: b.id, action: 'building.location_changed', actorId: userIds.admin } })
      expect(audits.length).toBeGreaterThan(0)
      expect(audits[0]).toMatchObject({ reason: 'building ok', entityType: 'building' })
      expect(JSON.stringify(audits[0].after)).toContain(eb.id)

      const ee = await service.submitEvidence(
        { target: { type: 'ENTRANCE', id: door.id }, kind: 'ADMIN_CHECK', source: 'ADMIN', proposed: { lat: door.lat + dLat(5), lng: door.lng } },
        admin(),
      )
      await service.accept(ee.id, { apply: true, verify: false }, admin())
      expect(await prisma.buildingEntrance.findUniqueOrThrow({ where: { id: door.id } })).toMatchObject({ locationVersion: 1, locationSource: 'ADMIN_PIN', locationStatus: 'UNVERIFIED' })
      await service.markDisputed({ type: 'ENTRANCE', id: door.id }, 'door moved', admin())
      expect((await prisma.buildingEntrance.findUniqueOrThrow({ where: { id: door.id } })).locationStatus).toBe('DISPUTED')
    })
  })

  describe('unauthorized decisions', () => {
    it('only a location.review holder decides: DATA_ENTRY, PLACE_OWNER (and a business owner is one) and USER are 403 on every decision and nothing changes', async () => {
      const p = await makePlace({ locationStatus: 'VERIFIED', locationVerifiedAt: new Date() })
      const e = await gps(p, 80) // disputes the place
      const before = await place(p.id)
      for (const who of ['staff', 'owner', 'user'] as const) {
        const a = as(who)
        await expect(service.accept(e.id, { apply: true, verify: true }, a)).rejects.toMatchObject({ status: 403 })
        await expect(service.reject(e.id, 'no', a)).rejects.toMatchObject({ status: 403 })
        await expect(service.markDisputed({ type: 'PLACE', id: p.id }, 'x', a)).rejects.toMatchObject({ status: 403 })
        await expect(service.resolveDispute({ type: 'PLACE', id: p.id }, { reason: 'x', verify: true }, a)).rejects.toMatchObject({ status: 403 })
      }
      expect((await ev(e.id)).status).toBe('PENDING')
      expect(await place(p.id)).toEqual(before)
    })
  })

  describe('admin reads', () => {
    it('the queue filters by status, kind and area, oldest first, and never shows the private photo key', async () => {
      const p = await makePlace()
      const e1 = await gps(p, 30)
      const e2 = await service.submitEvidence(
        { target: { type: 'PLACE', id: p.id }, kind: 'STOREFRONT_PHOTO', source: 'COLLECTOR', photoKey: 'evidence/private/key.jpg' },
        as('staff'),
      )
      const mine = (r: { items: { id: string }[] }) => r.items.filter((i) => [e1.id, e2.id].includes(i.id)).map((i) => i.id)
      expect(mine(await query.queue({ area: areaId, limit: 100 }))).toEqual([e1.id, e2.id])
      expect(mine(await query.queue({ area: areaId, kind: 'STOREFRONT_PHOTO' as never, limit: 100 }))).toEqual([e2.id])
      expect(mine(await query.queue({ area: otherAreaId, limit: 100 }))).toEqual([])
      const page = await query.queue({ area: areaId, limit: 1 })
      expect(page.items).toHaveLength(1)
      expect(page.nextCursor).toBe(page.items[0].id)
      const photo = (await query.queue({ area: areaId, kind: 'STOREFRONT_PHOTO' as never, limit: 100 })).items.find((i) => i.id === e2.id)!
      expect(photo).toMatchObject({ hasPhoto: true })
      expect(JSON.stringify(photo)).not.toContain('private/key')
      await service.reject(e1.id, 'no', admin())
      expect(mine(await query.queue({ area: areaId, status: 'REJECTED' as never, limit: 100 }))).toEqual([e1.id])
    })

    it('the public place response carries no evidence, correction, reviewer or version, only the trust summary', async () => {
      const p = await makePlace()
      const e = await gps(p, 30)
      await service.accept(e.id, { apply: true, verify: true }, admin())
      const pub = (await places.findOne(p.id, false)) as unknown as Record<string, unknown>
      expect(pub.location).toMatchObject({ status: 'VERIFIED', accuracyM: 7 })
      for (const key of ['locationEvidence', 'corrections', 'evidence', 'locationVerifiedById', 'locationVersion', 'locationSource'])
        expect(pub).not.toHaveProperty(key)
      expect(JSON.stringify(pub)).not.toContain(userIds.admin)
    })

    it('the place location history lists the evidence and the location change rows with reason, approver and evidence', async () => {
      const p = await makePlace()
      const e = await gps(p, 30)
      await service.accept(e.id, { apply: true, verify: true, reason: 'ok' }, admin())
      await places.update(p.id, { name: 'not a location field' }, { id: userIds.admin, role: 'ADMIN', source: 'STAFF' })
      const h = await query.placeHistory(p.id)
      expect(h.evidence.map((x) => x.id)).toContain(e.id)
      expect(h.changes.length).toBeGreaterThan(0)
      expect(h.changes.every((c) => c.field !== 'name' && c.field !== 'locationVersion')).toBe(true)
      expect(h.changes.find((c) => c.field === 'lat')).toMatchObject({ reason: 'ok', evidenceId: e.id, approvedBy: { id: userIds.admin } })
      await expect(query.placeHistory('nope')).rejects.toMatchObject({ status: 404 })
    })
  })

  describe('LocationEvidence table', () => {
    const insert = (cols: { placeId?: string; buildingId?: string; entranceId?: string; targetType: string }) =>
      prisma.$executeRaw`INSERT INTO "LocationEvidence" ("id","targetType","placeId","buildingId","entranceId","kind","source","baseVersion")
        VALUES (${randomUUID()}, ${cols.targetType}::"LocationTargetType", ${cols.placeId ?? null}, ${cols.buildingId ?? null}, ${cols.entranceId ?? null}, 'ADMIN_CHECK', 'ADMIN', 0)`

    it('the CHECK constraint refuses two targets, none, and a target that does not match targetType', async () => {
      const p = await makePlace()
      const b = await makeBuilding()
      await expect(insert({ targetType: 'PLACE', placeId: p.id, buildingId: b.id })).rejects.toThrow(/one_target_check/)
      await expect(insert({ targetType: 'PLACE' })).rejects.toThrow(/one_target_check/)
      await expect(insert({ targetType: 'BUILDING', placeId: p.id })).rejects.toThrow(/one_target_check/)
      await expect(insert({ targetType: 'PLACE', placeId: p.id })).resolves.toBe(1)
    })

    it('deleting a place takes its evidence along; the reviewer being deleted keeps the row', async () => {
      const p = await makePlace()
      const e = await gps(p, 30)
      const temp = await prisma.user.create({ data: { email: `loc-temp-${suffix}@example.test`, password: 'x', role: 'ADMIN' } })
      await service.reject(e.id, 'no', { sub: temp.id, role: 'ADMIN' })
      await prisma.user.delete({ where: { id: temp.id } })
      expect(await ev(e.id)).toMatchObject({ status: 'REJECTED', reviewedById: null })
      await prisma.place.delete({ where: { id: p.id } })
      expect(await prisma.locationEvidence.count({ where: { id: e.id } })).toBe(0)
    })
  })

  it('the in-test fixtures are what the suite assumes (a plain unverified place)', async () => {
    const p = await makePlace()
    expect(p.locationStatus).toBe(LocationStatus.UNVERIFIED)
  })
})
