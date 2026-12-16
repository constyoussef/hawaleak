import { ValidationPipe } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { LocationSource, LocationStatus, Prisma } from '@prisma/client'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { PrismaService } from '../../prisma.service'
import { AreaService } from '../area/area.service'
import { fakeAreaService } from '../area/testing'
import { CategoriesService } from '../categories/categories.service'
import { fakeCategoriesService } from '../categories/testing'
import { ChangesService } from '../changes/changes.service'
import { fakeChangesService } from '../changes/testing'
import { PlaceCategoryService } from '../places/place-category.service'
import { buildingDetail, withOpenStatus } from '../places/place-response'
import { CreatePlaceDto } from '../places/dto/create-place.dto'
import { UpdatePlaceDto } from '../places/dto/update-place.dto'
import { LocationService } from '../location/location.service'
import { PlacesService } from '../places/places.service'
import { OwnerUpdatePlaceDto } from '../owner/dto/owner.dto'
import { roleHas } from '../auth/permissions'
import { BuildingsService } from './buildings.service'
import {
  BuildingNearbyQueryDto,
  CreateBuildingDto,
  CreateEntranceDto,
  CreateFloorDto,
  CreateUnitDto,
  UpdateBuildingDto,
} from './dto/building.dto'
import { navigationTarget } from './navigation'
import { NO_LINKS, assertBuildingArea, resolvePlaceLinks } from './place-links'

const pipe = new ValidationPipe({ whitelist: true, transform: true })
const through = (cls: new () => object, body: object, type: 'body' | 'query' = 'body') =>
  pipe.transform(body, { type, metatype: cls }) as Promise<Record<string, unknown>>
const invalid = async (cls: new () => object, body: object) => (await validate(plainToInstance(cls, body))).length > 0

describe('Buildings (BL1.5a)', () => {
  describe('DTOs', () => {
    const base = { lat: 30.7, lng: 31.8 }

    it('lat and lng are range-checked on building and entrance', async () => {
      for (const cls of [CreateBuildingDto, CreateEntranceDto]) {
        expect(await invalid(cls, base)).toBe(false)
        for (const bad of [{ lat: 91, lng: 0 }, { lat: -91, lng: 0 }, { lat: 0, lng: 181 }, { lat: 0, lng: -181 }, { lat: 'x', lng: 0 }]) {
          expect(await invalid(cls, bad)).toBe(true)
        }
      }
    })

    it.each([
      ['name', 120],
      ['street', 120],
      ['buildingNumber', 20],
      ['landmarkAr', 120],
    ])('%s takes %i characters and not one more', async (field, max) => {
      expect(await invalid(CreateBuildingDto, { ...base, [field]: 'ع'.repeat(max) })).toBe(false)
      expect(await invalid(CreateBuildingDto, { ...base, [field]: 'ع'.repeat(max + 1) })).toBe(true)
    })

    it('floorsAbove / floorsBelow are bounded integers and may be null', async () => {
      expect(await invalid(CreateBuildingDto, { ...base, floorsAbove: 12, floorsBelow: 2 })).toBe(false)
      expect(await invalid(CreateBuildingDto, { ...base, floorsAbove: null })).toBe(false)
      expect(await invalid(CreateBuildingDto, { ...base, floorsAbove: -1 })).toBe(true)
      expect(await invalid(CreateBuildingDto, { ...base, floorsBelow: 1.5 })).toBe(true)
    })

    it('entrance kinds are the enum; unknown is rejected; stepFree may be null', async () => {
      for (const kind of ['MAIN', 'SIDE', 'BACK', 'SHOP_FRONT', 'OTHER']) expect(await invalid(CreateEntranceDto, { ...base, kind })).toBe(false)
      expect(await invalid(CreateEntranceDto, { ...base, kind: 'ROOF' })).toBe(true)
      expect(await invalid(CreateEntranceDto, { ...base, stepFree: null })).toBe(false)
    })

    it('floor level is -5..60 (integers only)', async () => {
      for (const level of [-5, 0, 1, 60]) expect(await invalid(CreateFloorDto, { level })).toBe(false)
      for (const level of [-6, 61, 1.5, 'x']) expect(await invalid(CreateFloorDto, { level })).toBe(true)
    })

    it('floor labels default to nothing here (the column defaults to the empty string) and are trimmed', async () => {
      expect(await through(CreateFloorDto, { level: 1 })).toEqual({ level: 1 })
      expect(await through(CreateFloorDto, { level: 1, labelAr: '  الأول ' })).toMatchObject({ labelAr: 'الأول' })
    })

    it('unit needs a label and a known kind', async () => {
      expect(await invalid(CreateUnitDto, { label: 'شقة 5', kind: 'APARTMENT' })).toBe(false)
      expect(await invalid(CreateUnitDto, {})).toBe(true)
      expect(await invalid(CreateUnitDto, { label: '' })).toBe(true)
      expect(await invalid(CreateUnitDto, { label: 'x', kind: 'GARAGE' })).toBe(true)
    })

    it('server-only state and confirmNew on update are stripped', async () => {
      const out = await through(UpdateBuildingDto, {
        name: 'x',
        confirmNew: true,
        areaId: 'a',
        locationStatus: 'VERIFIED',
        locationSource: 'FIELD_GPS',
        locationVersion: 9,
        locationVerifiedById: 'u',
        createdById: 'u',
        archivedAt: '2026-01-01',
      })
      expect(out).toEqual({ name: 'x' })
    })

    it('nearby radius is 5..100, default 25', async () => {
      expect(await through(BuildingNearbyQueryDto, { lat: '30', lng: '31' }, 'query')).toMatchObject({ radiusM: 25 })
      expect(await invalid(BuildingNearbyQueryDto, { lat: 30, lng: 31, radiusM: 4 })).toBe(true)
      expect(await invalid(BuildingNearbyQueryDto, { lat: 30, lng: 31, radiusM: 101 })).toBe(true)
      expect(await invalid(BuildingNearbyQueryDto, { lat: 30, lng: 31, radiusM: 100 })).toBe(false)
    })

    it('place DTOs accept the link fields (null clears); the owner DTO silently drops them', async () => {
      const body = { buildingId: 'b', floorId: null, unitId: 'u', entranceId: 'e', useBuildingPoint: true }
      for (const cls of [CreatePlaceDto, UpdatePlaceDto]) {
        expect(await through(cls, { name: 'x', lat: 30, lng: 31, ...body })).toMatchObject(body)
      }
      const owner = await through(OwnerUpdatePlaceDto, { ...body, phone: '0123' })
      for (const k of Object.keys(body)) expect(owner).not.toHaveProperty(k)
    })
  })

  describe('consistency rules (resolvePlaceLinks)', () => {
    // b1 (area A): floors f1, f2; unit u1 on f1; entrances e1. b2: floor g1, entrance e2. b3 is archived.
    const rows = {
      building: {
        b1: { id: 'b1', areaId: 'A', lat: 30, lng: 31, archivedAt: null, locationSource: LocationSource.FIELD_GPS, locationAccuracyM: 7 },
        b2: { id: 'b2', areaId: 'A', lat: 30.1, lng: 31.1, archivedAt: null, locationSource: LocationSource.ADMIN_PIN, locationAccuracyM: null },
        b3: { id: 'b3', areaId: 'A', lat: 30.2, lng: 31.2, archivedAt: new Date(), locationSource: LocationSource.ADMIN_PIN, locationAccuracyM: null },
        b4: { id: 'b4', areaId: 'B', lat: 31, lng: 32, archivedAt: null, locationSource: LocationSource.ADMIN_PIN, locationAccuracyM: null },
      } as Record<string, object>,
      floor: { f1: { buildingId: 'b1' }, f2: { buildingId: 'b1' }, g1: { buildingId: 'b2' } } as Record<string, object>,
      unit: { u1: { floorId: 'f1', floor: { buildingId: 'b1' } }, h1: { floorId: 'g1', floor: { buildingId: 'b2' } } } as Record<string, object>,
      entrance: { e1: { buildingId: 'b1' }, e2: { buildingId: 'b2' } } as Record<string, object>,
    }
    const lookup = (t: Record<string, object>) => ({ findUnique: jest.fn(async ({ where }: { where: { id: string } }) => t[where.id] ?? null) })
    const db = {
      building: lookup(rows.building),
      buildingFloor: lookup(rows.floor),
      buildingUnit: lookup(rows.unit),
      buildingEntrance: lookup(rows.entrance),
    } as unknown as Parameters<typeof resolvePlaceLinks>[0]
    const at = (over: object = {}) => ({ ...NO_LINKS, buildingId: 'b1', ...over })
    const code = async (p: Promise<unknown>) => {
      try {
        await p
      } catch (e) {
        return (e as { getResponse(): { code: string } }).getResponse().code
      }
      return 'OK'
    }

    it('a standalone place (nothing sent) has no links and no DB reads', async () => {
      const out = await resolvePlaceLinks(db, NO_LINKS, {})
      expect(out).toEqual({ data: NO_LINKS, building: null, point: null })
      expect(db.building.findUnique).not.toHaveBeenCalled()
    })

    it('links a building, floor, unit and entrance that belong together', async () => {
      const out = await resolvePlaceLinks(db, NO_LINKS, { buildingId: 'b1', floorId: 'f1', unitId: 'u1', entranceId: 'e1' })
      expect(out.data).toEqual({ buildingId: 'b1', floorId: 'f1', unitId: 'u1', entranceId: 'e1' })
    })

    it('floor from another building -> FLOOR_NOT_IN_BUILDING', async () => {
      expect(await code(resolvePlaceLinks(db, NO_LINKS, { buildingId: 'b1', floorId: 'g1' }))).toBe('FLOOR_NOT_IN_BUILDING')
      expect(await code(resolvePlaceLinks(db, NO_LINKS, { buildingId: 'b1', floorId: 'nope' }))).toBe('FLOOR_NOT_IN_BUILDING')
    })

    it('unit from another building -> UNIT_NOT_IN_BUILDING', async () => {
      expect(await code(resolvePlaceLinks(db, NO_LINKS, { buildingId: 'b1', unitId: 'h1' }))).toBe('UNIT_NOT_IN_BUILDING')
    })

    it('entrance from another building -> ENTRANCE_NOT_IN_BUILDING', async () => {
      expect(await code(resolvePlaceLinks(db, NO_LINKS, { buildingId: 'b1', entranceId: 'e2' }))).toBe('ENTRANCE_NOT_IN_BUILDING')
    })

    it('a unit sets its floor; a contradicting floor is UNIT_FLOOR_MISMATCH', async () => {
      expect((await resolvePlaceLinks(db, NO_LINKS, { buildingId: 'b1', unitId: 'u1' })).data.floorId).toBe('f1')
      expect(await code(resolvePlaceLinks(db, NO_LINKS, { buildingId: 'b1', unitId: 'u1', floorId: 'f2' }))).toBe('UNIT_FLOOR_MISMATCH')
    })

    it('floor, unit, entrance or useBuildingPoint without a building -> LINK_REQUIRES_BUILDING', async () => {
      for (const input of [{ floorId: 'f1' }, { unitId: 'u1' }, { entranceId: 'e1' }, { useBuildingPoint: true }]) {
        expect(await code(resolvePlaceLinks(db, NO_LINKS, input))).toBe('LINK_REQUIRES_BUILDING')
      }
      expect(await code(resolvePlaceLinks(db, NO_LINKS, { buildingId: null, floorId: 'f1' }))).toBe('LINK_REQUIRES_BUILDING')
    })

    it('buildingId: null clears floor, unit and entrance', async () => {
      const out = await resolvePlaceLinks(db, at({ floorId: 'f1', unitId: 'u1', entranceId: 'e1' }), { buildingId: null })
      expect(out.data).toEqual(NO_LINKS)
      expect(out.building).toBeNull()
    })

    it('an unknown building -> BUILDING_NOT_FOUND', async () => {
      expect(await code(resolvePlaceLinks(db, NO_LINKS, { buildingId: 'zzz' }))).toBe('BUILDING_NOT_FOUND')
    })

    it('a newly linked archived building -> BUILDING_ARCHIVED; an already linked one can be kept', async () => {
      expect(await code(resolvePlaceLinks(db, NO_LINKS, { buildingId: 'b3' }))).toBe('BUILDING_ARCHIVED')
      expect(await code(resolvePlaceLinks(db, at({ buildingId: 'b3' }), { useBuildingPoint: true }))).toBe('OK')
    })

    it('moving to another building drops the old floor, unit and entrance unless new ones are sent', async () => {
      const cur = at({ floorId: 'f1', unitId: 'u1', entranceId: 'e1' })
      expect((await resolvePlaceLinks(db, cur, { buildingId: 'b2' })).data).toEqual({ buildingId: 'b2', floorId: null, unitId: null, entranceId: null })
      expect((await resolvePlaceLinks(db, cur, { buildingId: 'b2', floorId: 'g1', entranceId: 'e2' })).data).toEqual({ buildingId: 'b2', floorId: 'g1', unitId: null, entranceId: 'e2' })
    })

    it('keeps the stored links when only another link is changed', async () => {
      const cur = at({ floorId: 'f1', unitId: 'u1', entranceId: 'e1' })
      expect((await resolvePlaceLinks(db, cur, { entranceId: null })).data).toEqual({ buildingId: 'b1', floorId: 'f1', unitId: 'u1', entranceId: null })
    })

    it('naming another floor without a unit resets the unit', async () => {
      const cur = at({ floorId: 'f1', unitId: 'u1' })
      expect((await resolvePlaceLinks(db, cur, { floorId: 'f2' })).data).toMatchObject({ floorId: 'f2', unitId: null })
    })

    it('useBuildingPoint returns the building point with its provenance', async () => {
      const out = await resolvePlaceLinks(db, NO_LINKS, { buildingId: 'b1', useBuildingPoint: true })
      expect(out.point).toEqual({ lat: 30, lng: 31, source: LocationSource.FIELD_GPS, accuracyM: 7 })
      expect((await resolvePlaceLinks(db, NO_LINKS, { buildingId: 'b1' })).point).toBeNull()
    })

    it('a building in another area than the place -> BUILDING_AREA_MISMATCH', async () => {
      const { building } = await resolvePlaceLinks(db, NO_LINKS, { buildingId: 'b4' })
      expect(() => assertBuildingArea(building, 'A')).toThrow()
      expect(() => assertBuildingArea(building, 'B')).not.toThrow()
      expect(() => assertBuildingArea(null, 'A')).not.toThrow()
    })
  })

  describe('navigation target', () => {
    const place = { lat: 30, lng: 31 }
    const door = (id: string, lat: number) => ({ id, lat, lng: 31.5, description: 'd', descriptionAr: 'و' })
    const building = { lat: 30.1, lng: 31.1, entrances: [door('primary', 30.2)] }

    it('1. the place\'s own entrance wins over the primary one', () => {
      expect(navigationTarget(place, door('own', 30.3), building)).toEqual({
        lat: 30.3,
        lng: 31.5,
        kind: 'ENTRANCE',
        entranceId: 'own',
        description: 'd',
        descriptionAr: 'و',
      })
    })

    it('2. else the building\'s primary entrance', () => {
      expect(navigationTarget(place, null, building)).toMatchObject({ kind: 'ENTRANCE', entranceId: 'primary', lat: 30.2 })
    })

    it('3. a place on the building\'s own point with no entrance -> BUILDING', () => {
      expect(navigationTarget({ lat: 30.1, lng: 31.1 }, null, { lat: 30.1, lng: 31.1, entrances: [] })).toEqual({ lat: 30.1, lng: 31.1, kind: 'BUILDING' })
    })

    it('4. else the place\'s own point: in a building without entrances, or standalone', () => {
      expect(navigationTarget(place, null, { lat: 30.1, lng: 31.1, entrances: [] })).toEqual({ lat: 30, lng: 31, kind: 'PLACE' })
      expect(navigationTarget(place, null, null)).toEqual({ lat: 30, lng: 31, kind: 'PLACE' })
      expect(navigationTarget(place, undefined, undefined)).toEqual({ lat: 30, lng: 31, kind: 'PLACE' })
    })

    it('an entrance beats the BUILDING case too', () => {
      expect(navigationTarget({ lat: 30.1, lng: 31.1 }, null, { ...building, lat: 30.1, lng: 31.1 }).kind).toBe('ENTRANCE')
    })
  })

  describe('place response contract', () => {
    const row = (over: object = {}) => ({
      hours: [],
      hoursExceptions: [],
      lat: 30,
      lng: 31,
      building: null,
      entrance: null,
      floor: null,
      unit: null,
      ...over,
    })
    const b = { id: 'b1', name: 'B', nameAr: 'ب', street: 's', streetAr: 'ش', buildingNumber: '5', landmark: 'l', landmarkAr: 'م', lat: 30.5, lng: 31.5, entrances: [{ id: 'e', lat: 30.6, lng: 31.6, description: null, descriptionAr: null }] }

    it('lists get navigation, floor and unit but no building or entrance object', () => {
      const out = withOpenStatus(row({ building: b, floor: { level: 2, label: '', labelAr: 'الثاني' }, unit: { label: 'شقة 5', kind: 'APARTMENT' } })) as Record<string, unknown>
      expect(out.navigation).toMatchObject({ kind: 'ENTRANCE', entranceId: 'e' })
      expect(out.floor).toEqual({ level: 2, label: '', labelAr: 'الثاني' })
      expect(out.unit).toEqual({ label: 'شقة 5', kind: 'APARTMENT' })
      expect(out).not.toHaveProperty('building')
      expect(out).not.toHaveProperty('entrance')
    })

    it('a standalone place navigates to its own point', () => {
      expect((withOpenStatus(row()) as Record<string, unknown>).navigation).toEqual({ lat: 30, lng: 31, kind: 'PLACE' })
    })

    it('rows selected without the include (partial selects) get no navigation', () => {
      expect(withOpenStatus({ hours: [], hoursExceptions: [], lat: 1, lng: 2 })).not.toHaveProperty('navigation')
    })

    it('the detail adds a building summary without coordinates or internals, and the entrance without a point', () => {
      const extra = buildingDetail(row({ building: b, entrance: { id: 'e', kind: 'SIDE', stepFree: true, lat: 1, lng: 2, description: 'd', descriptionAr: 'و' } }))
      expect(extra.building).toEqual({ id: 'b1', name: 'B', nameAr: 'ب', street: 's', streetAr: 'ش', buildingNumber: '5', landmark: 'l', landmarkAr: 'م' })
      expect(extra.entrance).toEqual({ kind: 'SIDE', description: 'd', descriptionAr: 'و', stepFree: true })
      expect(buildingDetail(row())).toEqual({ building: null, entrance: null })
      expect(buildingDetail({})).toEqual({})
    })
  })

  describe('permissions', () => {
    it('buildings.write: ADMIN and DATA_ENTRY only', () => {
      expect(roleHas('ADMIN', 'buildings.write')).toBe(true)
      expect(roleHas('DATA_ENTRY', 'buildings.write')).toBe(true)
      expect(roleHas('PLACE_OWNER', 'buildings.write')).toBe(false)
      expect(roleHas('USER', 'buildings.write')).toBe(false)
      expect(roleHas(undefined, 'buildings.write')).toBe(false)
    })

    it('buildings.archive: ADMIN only', () => {
      expect(roleHas('ADMIN', 'buildings.archive')).toBe(true)
      for (const r of ['DATA_ENTRY', 'PLACE_OWNER', 'USER'] as const) expect(roleHas(r, 'buildings.archive')).toBe(false)
      expect(roleHas(undefined, 'buildings.archive')).toBe(false)
    })
  })

  describe('BuildingsService', () => {
    const admin = { sub: 'admin-1', role: 'ADMIN' as const }
    const prisma = {
      locationEvidence: { create: jest.fn() },
      $transaction: jest.fn(),
      $queryRaw: jest.fn(),
      building: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn(), create: jest.fn(), update: jest.fn() },
      buildingEntrance: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn(), delete: jest.fn() },
      buildingFloor: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
      buildingUnit: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
      place: { count: jest.fn(), findMany: jest.fn() },
      auditEvent: { create: jest.fn() },
    }
    let service: BuildingsService
    const audited = () => prisma.auditEvent.create.mock.calls.map((c) => c[0].data)

    beforeEach(async () => {
      jest.clearAllMocks()
      prisma.$transaction.mockImplementation((cb: (tx: unknown) => unknown) => cb(prisma))
      prisma.$queryRaw.mockResolvedValue([])
      prisma.building.findMany.mockResolvedValue([])
      prisma.place.count.mockResolvedValue(0)
      prisma.place.findMany.mockResolvedValue([])
      const moduleRef = await Test.createTestingModule({
        providers: [BuildingsService, { provide: PrismaService, useValue: prisma }, { provide: AreaService, useValue: fakeAreaService() }],
      }).compile()
      service = moduleRef.get(BuildingsService)
    })

    it('create: area from the point, FIELD_GPS only with a fix, creator from the token, audited as platform', async () => {
      prisma.building.create.mockResolvedValue({ id: 'b1', lat: 30.7, lng: 31.8 })
      await service.create({ lat: 30.7, lng: 31.8, name: 'برج', fieldCollected: true, accuracyM: 6 }, admin)
      expect(prisma.building.create.mock.calls[0][0].data).toMatchObject({
        areaId: 'area_faqous',
        name: 'برج',
        locationSource: LocationSource.FIELD_GPS,
        locationAccuracyM: 6,
        createdById: 'admin-1',
      })
      expect(prisma.building.create.mock.calls[0][0].data).not.toHaveProperty('confirmNew')
      expect(audited()).toEqual([
        expect.objectContaining({ actorId: 'admin-1', actorDomain: 'platform', action: 'building.created', entityType: 'building', entityId: 'b1' }),
      ])
    })

    it('create: a building within 25 m is a 409 NEARBY_BUILDINGS with the candidates, nothing written', async () => {
      prisma.$queryRaw.mockResolvedValue([{ id: 'x', distanceM: 20.04 }])
      prisma.building.findMany.mockResolvedValue([{ id: 'x', name: 'Near' }])
      await expect(service.create({ lat: 30.7, lng: 31.8 }, admin)).rejects.toMatchObject({
        status: 409,
        response: { code: 'NEARBY_BUILDINGS', candidates: [{ id: 'x', name: 'Near', distanceM: 20 }] },
      })
      expect(prisma.building.create).not.toHaveBeenCalled()
      expect(prisma.auditEvent.create).not.toHaveBeenCalled()
    })

    it('create: confirmNew skips the check', async () => {
      prisma.$queryRaw.mockResolvedValue([{ id: 'x', distanceM: 5 }])
      prisma.building.create.mockResolvedValue({ id: 'b2' })
      await service.create({ lat: 30.7, lng: 31.8, confirmNew: true }, admin)
      expect(prisma.$queryRaw).not.toHaveBeenCalled()
      expect(prisma.building.create).toHaveBeenCalled()
    })

    it('update: a moved point bumps the version and resets a VERIFIED pin; the same point changes nothing; audited with before/after', async () => {
      const stored = { id: 'b1', areaId: 'area_faqous', lat: 30, lng: 31, locationStatus: LocationStatus.VERIFIED, locationVersion: 1 }
      prisma.building.findUnique.mockResolvedValue(stored)
      prisma.building.update.mockResolvedValue({ ...stored, lat: 30.001 })
      await service.update('b1', { lat: 30.001 }, admin)
      expect(prisma.building.update.mock.calls[0][0].data).toMatchObject({
        lat: 30.001,
        locationSource: LocationSource.ADMIN_PIN,
        locationVersion: { increment: 1 },
        locationStatus: LocationStatus.UNVERIFIED,
        locationVerifiedById: null,
      })
      expect(audited()[0]).toMatchObject({ action: 'building.updated', before: expect.objectContaining({ lat: 30 }), after: expect.objectContaining({ lat: 30.001 }) })
      // BL2a: the direct move leaves ACCEPTED ADMIN_CHECK evidence for the building.
      expect(prisma.locationEvidence.create.mock.calls[0][0].data).toMatchObject({
        targetType: 'BUILDING',
        buildingId: 'b1',
        kind: 'ADMIN_CHECK',
        source: 'ADMIN',
        status: 'ACCEPTED',
        baseVersion: 1,
        reviewedById: 'admin-1',
      })
      jest.clearAllMocks()
      prisma.$transaction.mockImplementation((cb: (tx: unknown) => unknown) => cb(prisma))
      prisma.building.findUnique.mockResolvedValue(stored)
      prisma.building.update.mockResolvedValue(stored)
      await service.update('b1', { lat: 30, name: 'n' }, admin)
      expect(prisma.building.update.mock.calls[0][0].data).toEqual({ lat: 30, name: 'n' })
      expect(prisma.locationEvidence.create).not.toHaveBeenCalled()
    })

    it('audit snapshots never carry createdById, locationVerifiedById or locationVersion', async () => {
      prisma.building.create.mockResolvedValue({ id: 'b', name: 'x', createdById: 'u', locationVerifiedById: 'u', locationVersion: 3 })
      await service.create({ lat: 30.7, lng: 31.8 }, admin)
      expect(audited()[0].after).toEqual({ id: 'b', name: 'x' })
    })

    it('archive: 409 BUILDING_HAS_PLACES while a non-INACTIVE place links; counts only non-INACTIVE places', async () => {
      prisma.building.findUnique.mockResolvedValue({ id: 'b1', archivedAt: null })
      const two = [{ id: 'p1', name: 'A', nameAr: 'أ' }, { id: 'p2', name: 'B', nameAr: null }]
      prisma.place.findMany.mockResolvedValue(two)
      await expect(service.archive('b1', admin)).rejects.toMatchObject({ status: 409, response: { code: 'BUILDING_HAS_PLACES', places: two } })
      expect(prisma.place.findMany).toHaveBeenCalledWith({
        where: { buildingId: 'b1', branchStatus: { not: 'INACTIVE' } },
        select: { id: true, name: true, nameAr: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        take: 20,
      })
      expect(prisma.building.update).not.toHaveBeenCalled()
    })

    it('list asks for place, entrance and floor counts', async () => {
      prisma.building.findMany.mockResolvedValue([])
      prisma.building.count.mockResolvedValue(0)
      await service.list({ page: 1, pageSize: 20, includeArchived: false })
      expect(prisma.building.findMany.mock.calls.at(-1)?.[0].include).toEqual({ _count: { select: { places: true, entrances: true, floors: true } } })
    })

    it('detail keeps locationVersion (not user ids) and gives each linked place its category', async () => {
      prisma.building.findUnique.mockResolvedValue({ id: 'b1', locationVersion: 4, places: [] })
      await service.findOne('b1')
      const args = prisma.building.findUnique.mock.calls.at(-1)?.[0]
      expect(args.omit).toEqual({ createdById: true, locationVerifiedById: true })
      expect(args.include.places.select.category).toEqual({ select: { id: true, nameAr: true, nameEn: true, icon: true, colorKey: true } })
    })

    it('archive: sets archivedAt and audits; restore clears it', async () => {
      prisma.building.findUnique.mockResolvedValue({ id: 'b1', archivedAt: null })
      prisma.building.update.mockResolvedValue({ id: 'b1', archivedAt: new Date() })
      await service.archive('b1', admin)
      expect(prisma.building.update.mock.calls[0][0].data.archivedAt).toBeInstanceOf(Date)
      prisma.building.findUnique.mockResolvedValue({ id: 'b1', archivedAt: new Date() })
      prisma.building.update.mockResolvedValue({ id: 'b1', archivedAt: null })
      await service.restore('b1', admin)
      expect(prisma.building.update.mock.calls[1][0].data).toEqual({ archivedAt: null })
      expect(audited().map((a) => a.action)).toEqual(['building.archived', 'building.restored'])
    })

    it('entrance: making one primary clears the flag on the others in the same transaction, and audits', async () => {
      prisma.building.findUnique.mockResolvedValue({ id: 'b1' })
      prisma.buildingEntrance.create.mockResolvedValue({ id: 'e2', isPrimary: true })
      await service.createEntrance('b1', { lat: 30, lng: 31, isPrimary: true }, admin)
      expect(prisma.buildingEntrance.updateMany).toHaveBeenCalledWith({ where: { buildingId: 'b1', isPrimary: true }, data: { isPrimary: false } })
      expect(prisma.$transaction).toHaveBeenCalledTimes(1)
      prisma.buildingEntrance.findFirst.mockResolvedValue({ id: 'e1', buildingId: 'b1', lat: 30, lng: 31, locationStatus: 'UNVERIFIED' })
      prisma.buildingEntrance.update.mockResolvedValue({ id: 'e1', isPrimary: true })
      await service.updateEntrance('b1', 'e1', { isPrimary: true }, admin)
      expect(prisma.buildingEntrance.updateMany).toHaveBeenLastCalledWith({ where: { buildingId: 'b1', isPrimary: true, id: { not: 'e1' } }, data: { isPrimary: false } })
      expect(audited().map((a) => [a.action, a.entityType])).toEqual([
        ['building_entrance.created', 'building_entrance'],
        ['building_entrance.updated', 'building_entrance'],
      ])
    })

    it('entrance, floor and unit deletes are 409 while a place references them, and nothing is deleted', async () => {
      const one = [{ id: 'p1', name: 'A', nameAr: 'أ' }]
      prisma.place.findMany.mockResolvedValue(one)
      prisma.buildingEntrance.findFirst.mockResolvedValue({ id: 'e1' })
      await expect(service.deleteEntrance('b1', 'e1', admin)).rejects.toMatchObject({ status: 409, response: { code: 'ENTRANCE_IN_USE', places: one } })
      prisma.buildingFloor.findFirst.mockResolvedValue({ id: 'f1' })
      await expect(service.deleteFloor('b1', 'f1', admin)).rejects.toMatchObject({ status: 409, response: { code: 'FLOOR_IN_USE', places: one } })
      expect(prisma.place.findMany.mock.calls.at(-1)?.[0].where).toEqual({ OR: [{ floorId: 'f1' }, { unit: { floorId: 'f1' } }] })
      prisma.buildingUnit.findFirst.mockResolvedValue({ id: 'u1' })
      await expect(service.deleteUnit('b1', 'f1', 'u1', admin)).rejects.toMatchObject({ status: 409, response: { code: 'UNIT_IN_USE', places: one } })
      for (const t of [prisma.buildingEntrance, prisma.buildingFloor, prisma.buildingUnit]) expect(t.delete).not.toHaveBeenCalled()
      expect(prisma.auditEvent.create).not.toHaveBeenCalled()
    })

    it('unused floor, unit and entrance deletes go through and are audited', async () => {
      prisma.buildingEntrance.findFirst.mockResolvedValue({ id: 'e1' })
      prisma.buildingFloor.findFirst.mockResolvedValue({ id: 'f1' })
      prisma.buildingUnit.findFirst.mockResolvedValue({ id: 'u1' })
      await service.deleteUnit('b1', 'f1', 'u1', admin)
      await service.deleteFloor('b1', 'f1', admin)
      await service.deleteEntrance('b1', 'e1', admin)
      expect(audited().map((a) => a.action)).toEqual(['building_unit.deleted', 'building_floor.deleted', 'building_entrance.deleted'])
      expect(audited().map((a) => a.entityType)).toEqual(['building_unit', 'building_floor', 'building_entrance'])
    })

    it('a duplicate floor or unit is a 409, not a 500', async () => {
      const dup = new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' })
      prisma.building.findUnique.mockResolvedValue({ id: 'b1' })
      prisma.buildingFloor.create.mockRejectedValue(dup)
      await expect(service.createFloor('b1', { level: 1 }, admin)).rejects.toMatchObject({ status: 409, response: { code: 'FLOOR_EXISTS' } })
      prisma.buildingFloor.findFirst.mockResolvedValue({ id: 'f1' })
      prisma.buildingUnit.create.mockRejectedValue(dup)
      await expect(service.createUnit('b1', 'f1', { label: 'x' }, admin)).rejects.toMatchObject({ status: 409, response: { code: 'UNIT_EXISTS' } })
    })

    it('a floor or entrance of another building is a 404', async () => {
      prisma.buildingFloor.findFirst.mockResolvedValue(null)
      await expect(service.updateFloor('b1', 'other', { level: 2 }, admin)).rejects.toMatchObject({ status: 404 })
      await expect(service.createUnit('b1', 'other', { label: 'x' }, admin)).rejects.toMatchObject({ status: 404 })
    })
  })

  describe('place writes with building links', () => {
    const prisma = {
      business: { create: jest.fn() },
      place: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
      building: { findUnique: jest.fn() },
      buildingFloor: { findUnique: jest.fn() },
      buildingUnit: { findUnique: jest.fn() },
      buildingEntrance: { findUnique: jest.fn() },
      locationEvidence: { create: jest.fn() },
      $transaction: jest.fn(),
    }
    let service: PlacesService
    let changes = fakeChangesService()
    const staff = { sub: 'staff-1', role: 'ADMIN' as const }
    const stored = (over: object = {}) => ({
      id: 'p',
      categoryId: 'c',
      areaId: 'area_faqous',
      attributes: {},
      lat: 30.7,
      lng: 31.8,
      buildingId: null,
      floorId: null,
      unitId: null,
      entranceId: null,
      locationSource: LocationSource.LEGACY,
      locationAccuracyM: null,
      locationStatus: LocationStatus.UNVERIFIED,
      hours: [],
      hoursExceptions: [],
      ...over,
    })
    const b1 = { id: 'b1', areaId: 'area_faqous', lat: 30.71, lng: 31.81, archivedAt: null, locationSource: LocationSource.FIELD_GPS, locationAccuracyM: 5 }
    const updated = () => prisma.place.update.mock.calls[0][0].data
    const logged = () => (changes.record.mock.calls[0]?.[3] ?? []) as { field: string; oldValue: unknown; newValue: unknown }[]

    beforeEach(async () => {
      jest.clearAllMocks()
      changes = fakeChangesService()
      prisma.$transaction.mockImplementation((cb: (tx: unknown) => unknown) => cb(prisma))
      prisma.business.create.mockResolvedValue({ id: 'biz' })
      prisma.place.create.mockResolvedValue({ id: 'n', hours: [], hoursExceptions: [] })
      prisma.place.findUnique.mockResolvedValue(stored())
      prisma.building.findUnique.mockResolvedValue(b1)
      const moduleRef = await Test.createTestingModule({
        providers: [
          PlacesService,
          PlaceCategoryService,
          { provide: PrismaService, useValue: prisma },
          { provide: ChangesService, useValue: changes },
          { provide: AreaService, useValue: fakeAreaService() },
          { provide: LocationService, useValue: { submitEvidence: jest.fn() } },
          { provide: CategoriesService, useValue: fakeCategoriesService() },
        ],
      }).compile()
      service = moduleRef.get(PlacesService)
    })

    it('linking a building writes the link columns and logs one PlaceChange per changed link', async () => {
      prisma.buildingEntrance.findUnique.mockResolvedValue({ buildingId: 'b1' })
      await service.update('p', { buildingId: 'b1', entranceId: 'e1' })
      expect(updated()).toMatchObject({ buildingId: 'b1', floorId: null, unitId: null, entranceId: 'e1' })
      expect(updated()).not.toHaveProperty('lat') // the place keeps its own point
      expect(logged().map((c) => [c.field, c.oldValue, c.newValue])).toEqual([
        ['buildingId', null, 'b1'],
        ['entranceId', null, 'e1'],
      ])
    })

    it('unlinking logs the cleared links', async () => {
      prisma.place.findUnique.mockResolvedValue(stored({ buildingId: 'b1', floorId: 'f1', unitId: 'u1', entranceId: 'e1' }))
      await service.update('p', { buildingId: null })
      expect(updated()).toMatchObject({ buildingId: null, floorId: null, unitId: null, entranceId: null })
      expect(logged().map((c) => c.field)).toEqual(['buildingId', 'floorId', 'unitId', 'entranceId'])
    })

    it('an update that does not mention links does not touch them or read buildings', async () => {
      await service.update('p', { name: 'Y' })
      expect(prisma.building.findUnique).not.toHaveBeenCalled()
      for (const k of ['buildingId', 'floorId', 'unitId', 'entranceId']) expect(updated()).not.toHaveProperty(k)
    })

    it('useBuildingPoint moves the place like any pin move: building point, source copied, version++, VERIFIED -> UNVERIFIED', async () => {
      prisma.place.findUnique.mockResolvedValue(stored({ locationStatus: LocationStatus.VERIFIED, locationVerifiedAt: new Date(), locationVerifiedById: 'a' }))
      await service.update('p', { buildingId: 'b1', useBuildingPoint: true, lat: 1, lng: 2 })
      expect(updated()).toMatchObject({
        lat: 30.71,
        lng: 31.81,
        locationSource: LocationSource.FIELD_GPS,
        locationAccuracyM: 5,
        locationVersion: { increment: 1 },
        locationStatus: LocationStatus.UNVERIFIED,
        locationVerifiedAt: null,
        locationVerifiedById: null,
      })
      expect(updated()).not.toHaveProperty('useBuildingPoint')
      expect(logged().map((c) => c.field)).toEqual(expect.arrayContaining(['buildingId', 'lat', 'lng', 'locationSource']))
    })

    it('useBuildingPoint with the place already on that point changes no location state', async () => {
      prisma.place.findUnique.mockResolvedValue(stored({ lat: 30.71, lng: 31.81 }))
      await service.update('p', { buildingId: 'b1', useBuildingPoint: true })
      expect(updated()).not.toHaveProperty('locationVersion')
    })

    it('a building in another area than the place is a 400 and nothing is written', async () => {
      prisma.building.findUnique.mockResolvedValue({ ...b1, areaId: 'elsewhere' })
      await expect(service.update('p', { buildingId: 'b1' })).rejects.toMatchObject({ response: { code: 'BUILDING_AREA_MISMATCH' } })
      expect(prisma.place.update).not.toHaveBeenCalled()
    })

    it('a place already linked to a building cannot be moved into another area (no link field in the body)', async () => {
      prisma.place.findUnique.mockResolvedValue(stored({ buildingId: 'b1' }))
      prisma.building.findUnique.mockResolvedValue({ areaId: 'area_faqous' })
      const areas = (service as unknown as { area: { containing: jest.Mock } }).area
      areas.containing.mockResolvedValueOnce('elsewhere')
      await expect(service.update('p', { lat: 31.2, lng: 32 })).rejects.toMatchObject({ response: { code: 'BUILDING_AREA_MISMATCH' } })
      expect(prisma.place.update).not.toHaveBeenCalled()
      // Moving within the same area, or unlinking in the same write, is fine.
      await service.update('p', { lat: 30.72, lng: 31.8 })
      expect(prisma.place.update).toHaveBeenCalledTimes(1)
      areas.containing.mockResolvedValueOnce('elsewhere')
      await service.update('p', { buildingId: null, lat: 31.2, lng: 32 })
      expect(prisma.place.update).toHaveBeenCalledTimes(2)
    })

    it('a floor of another building is a 400 and nothing is written', async () => {
      prisma.buildingFloor.findUnique.mockResolvedValue({ buildingId: 'other' })
      await expect(service.update('p', { buildingId: 'b1', floorId: 'f9' })).rejects.toMatchObject({ response: { code: 'FLOOR_NOT_IN_BUILDING' } })
      expect(prisma.place.update).not.toHaveBeenCalled()
      expect(changes.record).not.toHaveBeenCalled()
    })

    it('create: links, useBuildingPoint takes the building point and source, a mismatched area is a 400', async () => {
      await service.create({ name: 'P', type: 'PHARMACY', lat: 1, lng: 2, buildingId: 'b1', useBuildingPoint: true } as never, staff)
      expect(prisma.place.create.mock.calls[0][0].data).toMatchObject({
        buildingId: 'b1',
        floorId: null,
        lat: 30.71,
        lng: 31.81,
        locationSource: LocationSource.FIELD_GPS,
        locationAccuracyM: 5,
      })
      expect(prisma.place.create.mock.calls[0][0].data).not.toHaveProperty('useBuildingPoint')
      prisma.building.findUnique.mockResolvedValue({ ...b1, areaId: 'elsewhere' })
      await expect(service.create({ name: 'P', type: 'PHARMACY', lat: 1, lng: 2, buildingId: 'b1' } as never, staff)).rejects.toMatchObject({ response: { code: 'BUILDING_AREA_MISMATCH' } })
    })
  })
})
