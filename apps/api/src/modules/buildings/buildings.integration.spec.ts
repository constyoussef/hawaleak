import { randomUUID } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import { AreaStatus, LocationSource, PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import { ChangesService } from '../changes/changes.service'
import { fakeAreaService } from '../area/testing'
import { LocationService } from '../location/location.service'
import { PlacesService } from '../places/places.service'
import { BuildingsService } from './buildings.service'
import type { AreaService } from '../area/area.service'
import type { PlaceCategoryService } from '../places/place-category.service'
import type { PrismaService } from '../../prisma.service'

/**
 * Buildings (BL1.5a, ADR-052) against a REAL Postgres with PostGIS: the
 * partial unique index, the nearby / duplicate guard, several businesses in
 * one building, standalone places, navigation, the in-use deletes and the
 * place link rules end to end.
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

/** Degrees of latitude that are `m` metres. */
const dLat = (m: number) => m / 111_195

suite('BL1.5a buildings on a real Postgres with PostGIS', () => {
  jest.setTimeout(60_000)

  const suffix = randomUUID().slice(0, 8)
  const LAT = 30
  const LNG = 31
  let pool: Pool
  let prisma: PrismaClient
  let buildings: BuildingsService
  let places: PlacesService
  let areaId: string
  let categoryId: string
  let userId: string
  let admin: { sub: string; role: 'ADMIN' }
  const placeIds: string[] = []
  const buildingIds: string[] = []

  const makePlace = async (extra: Record<string, unknown> = {}) => {
    const row = await prisma.place.create({
      data: {
        name: `Bld ${suffix}`,
        categoryId,
        areaId,
        lat: LAT + 0.1,
        lng: LNG + 0.1,
        ...extra,
      },
      select: { id: true },
    })
    placeIds.push(row.id)
    return row.id
  }
  /** A building created through the service, far from the others (own spot on the grid). */
  let spot = 0
  const makeBuilding = async (extra: Record<string, unknown> = {}) => {
    spot += 1
    const b = await buildings.create(
      { lat: LAT + spot * 0.01, lng: LNG, ...extra },
      admin,
    )
    buildingIds.push(b.id)
    return b
  }
  const nav = async (placeId: string) =>
    (
      (await places.findOne(placeId, false)) as unknown as {
        navigation: Record<string, unknown>
      }
    ).navigation

  beforeAll(async () => {
    const url = assertSafeTestDatabaseUrl(TEST_URL)
    pool = new Pool({ connectionString: url, max: 3 })
    prisma = new PrismaClient({ adapter: new PrismaPg(pool) })
    areaId = (
      await prisma.area.create({
        data: {
          slug: `bld-${suffix}`,
          slugAr: `bld-ar-${suffix}`,
          nameAr: 'منطقة',
          nameEn: 'Area',
          lat: LAT,
          lng: LNG,
          radiusKm: 100,
          status: AreaStatus.LIVE,
        },
        select: { id: true },
      })
    ).id
    categoryId = (
      await prisma.category.create({
        data: {
          slug: `bld-cat-${suffix}`,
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
    userId = (
      await prisma.user.create({
        data: {
          email: `bld-${suffix}@example.test`,
          password: 'x',
          role: 'ADMIN',
        },
        select: { id: true },
      })
    ).id
    admin = { sub: userId, role: 'ADMIN' }
    const areas = fakeAreaService()
    areas.areaForPlace.mockResolvedValue(areaId)
    areas.containing.mockResolvedValue(areaId)
    buildings = new BuildingsService(
      prisma as unknown as PrismaService,
      areas as unknown as AreaService,
    )
    places = new PlacesService(
      prisma as unknown as PrismaService,
      areas as unknown as AreaService,
      {} as PlaceCategoryService,
      new ChangesService(prisma as unknown as PrismaService),
      new LocationService(
        prisma as unknown as PrismaService,
        new ChangesService(prisma as unknown as PrismaService),
        areas as unknown as AreaService,
      ),
    )
  })

  afterAll(async () => {
    if (!prisma) return // the guard refused: nothing was created
    try {
      await prisma.placeChange.deleteMany({
        where: { placeId: { in: placeIds } },
      })
      await prisma.place.deleteMany({ where: { id: { in: placeIds } } })
      await prisma.auditEvent.deleteMany({ where: { actorId: userId } })
      await prisma.building.deleteMany({ where: { areaId } })
      if (userId) await prisma.user.deleteMany({ where: { id: userId } })
      if (categoryId)
        await prisma.category.deleteMany({ where: { id: categoryId } })
      if (areaId) await prisma.area.deleteMany({ where: { id: areaId } })
    } finally {
      await prisma.$disconnect()
    }
  })

  it('existing places have all four building links null and no building row is needed (migration on a DB with places)', async () => {
    const id = `legacy-${suffix}`
    await prisma.$executeRaw`INSERT INTO "Place" ("id", "name", "categoryId", "areaId", "lat", "lng", "source", "updatedAt")
      VALUES (${id}, 'legacy', ${categoryId}, ${areaId}, 30, 31, 'FIELD', now())`
    placeIds.push(id)
    expect(
      await prisma.place.findUniqueOrThrow({
        where: { id },
        select: {
          buildingId: true,
          floorId: true,
          unitId: true,
          entranceId: true,
        },
      }),
    ).toEqual({
      buildingId: null,
      floorId: null,
      unitId: null,
      entranceId: null,
    })
  })

  it('geo is generated from lat/lng for buildings and entrances', async () => {
    const b = await makeBuilding()
    const e = await buildings.createEntrance(
      b.id,
      { lat: LAT + 0.5, lng: LNG + 0.5 },
      admin,
    )
    const [bg] = await prisma.$queryRaw<
      { wkt: string }[]
    >`SELECT ST_AsText("geo"::geometry) AS wkt FROM "Building" WHERE id = ${b.id}`
    const [eg] = await prisma.$queryRaw<
      { wkt: string }[]
    >`SELECT ST_AsText("geo"::geometry) AS wkt FROM "BuildingEntrance" WHERE id = ${e.id}`
    expect(bg.wkt).toBe(`POINT(${b.lng} ${b.lat})`)
    expect(eg.wkt).toBe(`POINT(${LNG + 0.5} ${LAT + 0.5})`)
  })

  it('defaults: UNVERIFIED, version 0, a pin source set by the server', async () => {
    const b = await makeBuilding({ fieldCollected: true, accuracyM: 4 })
    const row = await prisma.building.findUniqueOrThrow({ where: { id: b.id } })
    expect(row).toMatchObject({
      locationStatus: 'UNVERIFIED',
      locationVersion: 0,
      locationSource: LocationSource.FIELD_GPS,
      locationAccuracyM: 4,
      createdById: userId,
      archivedAt: null,
    })
    expect(b).not.toHaveProperty('createdById')
    expect(b).not.toHaveProperty('locationVersion')
  })

  it('the partial unique index rejects a second primary entrance at the DB level', async () => {
    const b = await makeBuilding()
    await prisma.buildingEntrance.create({
      data: { buildingId: b.id, lat: LAT, lng: LNG, isPrimary: true },
    })
    await expect(
      prisma.buildingEntrance.create({
        data: { buildingId: b.id, lat: LAT, lng: LNG, isPrimary: true },
      }),
    ).rejects.toThrow()
    // Several non-primary entrances, and a primary in another building, are fine.
    await prisma.buildingEntrance.createMany({
      data: [
        { buildingId: b.id, lat: LAT, lng: LNG },
        { buildingId: b.id, lat: LAT, lng: LNG },
      ],
    })
    const other = await makeBuilding()
    await prisma.buildingEntrance.create({
      data: { buildingId: other.id, lat: LAT, lng: LNG, isPrimary: true },
    })
  })

  it('the service switches the primary entrance atomically', async () => {
    const b = await makeBuilding()
    const e1 = await buildings.createEntrance(
      b.id,
      { lat: LAT, lng: LNG, isPrimary: true },
      admin,
    )
    const e2 = await buildings.createEntrance(
      b.id,
      { lat: LAT, lng: LNG, isPrimary: true },
      admin,
    )
    await buildings.updateEntrance(b.id, e1.id, { isPrimary: true }, admin)
    const rows = await prisma.buildingEntrance.findMany({
      where: { buildingId: b.id, isPrimary: true },
    })
    expect(rows.map((r) => r.id)).toEqual([e1.id])
    expect(
      await prisma.buildingEntrance.findUniqueOrThrow({ where: { id: e2.id } }),
    ).toMatchObject({ isPrimary: false })
  })

  it('nearby check: 20 m away -> 409 NEARBY_BUILDINGS with the candidate; 30 m -> created; confirmNew bypasses', async () => {
    const a = await makeBuilding()
    await expect(
      buildings.create({ lat: a.lat + dLat(20), lng: a.lng }, admin),
    ).rejects.toMatchObject({
      status: 409,
      response: {
        code: 'NEARBY_BUILDINGS',
        candidates: [expect.objectContaining({ id: a.id })],
      },
    })
    const far = await buildings.create(
      { lat: a.lat + dLat(30), lng: a.lng },
      admin,
    )
    buildingIds.push(far.id)
    const forced = await buildings.create(
      { lat: a.lat + dLat(10), lng: a.lng, confirmNew: true },
      admin,
    )
    buildingIds.push(forced.id)
    expect(
      await prisma.building.count({
        where: { id: { in: [a.id, far.id, forced.id] } },
      }),
    ).toBe(3)
  })

  it('nearby lists non-archived buildings within the radius, nearest first, with distanceM', async () => {
    const a = await makeBuilding()
    const near = await buildings.create(
      { lat: a.lat + dLat(12), lng: a.lng, confirmNew: true },
      admin,
    )
    const mid = await buildings.create(
      { lat: a.lat + dLat(45), lng: a.lng },
      admin,
    )
    const gone = await buildings.create(
      { lat: a.lat + dLat(90), lng: a.lng },
      admin,
    )
    buildingIds.push(near.id, mid.id, gone.id)
    await buildings.archive(gone.id, admin)
    const out = await buildings.nearby({ lat: a.lat, lng: a.lng, radiusM: 100 })
    expect(out.items.map((b) => b.id)).toEqual([a.id, near.id, mid.id])
    expect(out.items[0].distanceM).toBe(0)
    expect(out.items[1].distanceM).toBeGreaterThan(11)
    expect(out.items[1].distanceM).toBeLessThan(13)
    expect(
      (
        await buildings.nearby({ lat: a.lat, lng: a.lng, radiusM: 25 })
      ).items.map((b) => b.id),
    ).toEqual([a.id, near.id])
    // An archived building does not trigger the duplicate guard either.
    const again = await buildings.create(
      { lat: a.lat + dLat(90), lng: a.lng },
      admin,
    )
    buildingIds.push(again.id)
  })

  it('MULTIPLE BUSINESSES IN ONE BUILDING: two places on different floors and units share the primary entrance', async () => {
    const b = await makeBuilding({
      street: 'شارع النصر',
      buildingNumber: '12 أ',
    })
    const door = await buildings.createEntrance(
      b.id,
      {
        lat: b.lat + dLat(8),
        lng: b.lng,
        isPrimary: true,
        description: 'Main door',
        descriptionAr: 'الباب الرئيسي',
      },
      admin,
    )
    const f1 = await buildings.createFloor(
      b.id,
      { level: 1, labelAr: 'الأول' },
      admin,
    )
    const f2 = await buildings.createFloor(
      b.id,
      { level: 2, labelAr: 'الثاني' },
      admin,
    )
    const u1 = await buildings.createUnit(
      b.id,
      f1.id,
      { label: 'شقة 5', kind: 'APARTMENT' },
      admin,
    )
    const u2 = await buildings.createUnit(
      b.id,
      f2.id,
      { label: 'عيادة 7', kind: 'OFFICE' },
      admin,
    )
    const p1 = await makePlace()
    const p2 = await makePlace()
    await places.update(p1, { buildingId: b.id, unitId: u1.id })
    await places.update(p2, { buildingId: b.id, floorId: f2.id, unitId: u2.id })

    const d1 = (await places.findOne(p1, false)) as unknown as Record<
      string,
      any
    >
    const d2 = (await places.findOne(p2, false)) as unknown as Record<
      string,
      any
    >
    // The unit implied the floor.
    expect(d1.floor).toEqual({ level: 1, label: '', labelAr: 'الأول' })
    expect(d1.unit).toEqual({ label: 'شقة 5', kind: 'APARTMENT' })
    expect(d2.floor).toMatchObject({ level: 2 })
    expect(d2.unit).toEqual({ label: 'عيادة 7', kind: 'OFFICE' })
    expect(d1.building).toMatchObject({
      id: b.id,
      street: 'شارع النصر',
      buildingNumber: '12 أ',
    })
    expect(d1.entrance).toBeNull()
    // Both navigate to the shared primary entrance.
    for (const d of [d1, d2]) {
      expect(d.navigation).toEqual({
        lat: door.lat,
        lng: door.lng,
        kind: 'ENTRANCE',
        entranceId: door.id,
        description: 'Main door',
        descriptionAr: 'الباب الرئيسي',
      })
    }
    // Public responses carry no internals or flat link columns.
    for (const k of [
      'buildingId',
      'floorId',
      'unitId',
      'entranceId',
      'locationVersion',
      'locationSource',
    ])
      expect(d1).not.toHaveProperty(k)
    // The building page lists both places.
    const page = await buildings.findOne(b.id)
    expect(page.places.map((p) => p.id).sort()).toEqual([p1, p2].sort())
    expect(page.floors.map((f) => f.level)).toEqual([1, 2])
    expect(page.floors[0].units.map((u) => u.label)).toEqual(['شقة 5'])
    // Both link changes are in the place change log.
    const fields = (
      await prisma.placeChange.findMany({ where: { placeId: p1 } })
    )
      .map((c) => c.field)
      .sort()
    expect(fields).toEqual(['buildingId', 'floorId', 'unitId'])
  })

  it('STANDALONE PLACE: no building, navigation is its own point, floor/unit null', async () => {
    const id = await makePlace({ lat: 30.4, lng: 31.4 })
    const d = (await places.findOne(id, false)) as unknown as Record<
      string,
      unknown
    >
    expect(d).toMatchObject({
      building: null,
      entrance: null,
      floor: null,
      unit: null,
      navigation: { lat: 30.4, lng: 31.4, kind: 'PLACE' },
    })
  })

  it("a place's own entrance overrides the primary one; in a building with no entrance the place point is used", async () => {
    const b = await makeBuilding()
    const primary = await buildings.createEntrance(
      b.id,
      { lat: b.lat + dLat(5), lng: b.lng, isPrimary: true },
      admin,
    )
    const side = await buildings.createEntrance(
      b.id,
      {
        lat: b.lat,
        lng: b.lng + dLat(5),
        kind: 'SIDE',
        stepFree: true,
        descriptionAr: 'الباب الجانبي',
      },
      admin,
    )
    const id = await makePlace({ lat: 30.4, lng: 31.4 })
    await places.update(id, { buildingId: b.id })
    expect(await nav(id)).toMatchObject({
      kind: 'ENTRANCE',
      entranceId: primary.id,
    })
    await places.update(id, { entranceId: side.id })
    expect(await nav(id)).toMatchObject({
      kind: 'ENTRANCE',
      entranceId: side.id,
      lat: side.lat,
      lng: side.lng,
    })
    expect(
      ((await places.findOne(id, false)) as unknown as { entrance: unknown })
        .entrance,
    ).toEqual({
      kind: 'SIDE',
      description: null,
      descriptionAr: 'الباب الجانبي',
      stepFree: true,
    })
    const bare = await makeBuilding()
    const id2 = await makePlace({ lat: 30.4, lng: 31.4 })
    await places.update(id2, { buildingId: bare.id })
    expect(await nav(id2)).toEqual({ lat: 30.4, lng: 31.4, kind: 'PLACE' })
  })

  it('useBuildingPoint: the place takes the building point as a normal pin move (version++, source copied), navigation is BUILDING without an entrance', async () => {
    const b = await makeBuilding({ fieldCollected: true, accuracyM: 5 })
    const id = await makePlace({ lat: 30.4, lng: 31.4, locationVersion: 2 })
    await places.update(id, { buildingId: b.id, useBuildingPoint: true })
    const p = await prisma.place.findUniqueOrThrow({ where: { id } })
    expect(p).toMatchObject({
      lat: b.lat,
      lng: b.lng,
      locationSource: LocationSource.FIELD_GPS,
      locationAccuracyM: 5,
      locationVersion: 3,
    })
    expect(await nav(id)).toEqual({ lat: b.lat, lng: b.lng, kind: 'BUILDING' })
    const [g] = await prisma.$queryRaw<
      { wkt: string }[]
    >`SELECT ST_AsText("geo"::geometry) AS wkt FROM "Place" WHERE id = ${id}`
    expect(g.wkt).toBe(`POINT(${b.lng} ${b.lat})`)
  })

  it('consistency rules over real rows: wrong floor, wrong entrance, unit/floor mismatch, no building', async () => {
    const b = await makeBuilding()
    const o = await makeBuilding()
    const f = await buildings.createFloor(b.id, { level: 1 }, admin)
    const f2 = await buildings.createFloor(b.id, { level: 2 }, admin)
    const of = await buildings.createFloor(o.id, { level: 1 }, admin)
    const u = await buildings.createUnit(b.id, f.id, { label: 'u1' }, admin)
    const oe = await buildings.createEntrance(
      o.id,
      { lat: LAT, lng: LNG },
      admin,
    )
    const id = await makePlace()
    const code = async (body: Record<string, unknown>) =>
      (
        (await places.update(id, body as never).catch((e) => e)) as {
          response?: { code: string }
        }
      ).response?.code
    expect(await code({ buildingId: b.id, floorId: of.id })).toBe(
      'FLOOR_NOT_IN_BUILDING',
    )
    expect(await code({ buildingId: b.id, entranceId: oe.id })).toBe(
      'ENTRANCE_NOT_IN_BUILDING',
    )
    expect(await code({ buildingId: b.id, unitId: u.id, floorId: f2.id })).toBe(
      'UNIT_FLOOR_MISMATCH',
    )
    expect(await code({ floorId: f.id })).toBe('LINK_REQUIRES_BUILDING')
    expect(
      await prisma.place.findUniqueOrThrow({
        where: { id },
        select: { buildingId: true, floorId: true },
      }),
    ).toEqual({ buildingId: null, floorId: null })
  })

  it('a building in another area than the place is a 400', async () => {
    const other = await prisma.area.create({
      data: {
        slug: `bld2-${suffix}`,
        slugAr: `bld2-ar-${suffix}`,
        nameAr: 'أخرى',
        nameEn: 'Other',
        lat: 10,
        lng: 10,
        radiusKm: 1,
        status: AreaStatus.LIVE,
      },
      select: { id: true },
    })
    try {
      const far = await prisma.building.create({
        data: { areaId: other.id, lat: 10, lng: 10 },
        select: { id: true },
      })
      const id = await makePlace()
      await expect(
        places.update(id, { buildingId: far.id }),
      ).rejects.toMatchObject({ response: { code: 'BUILDING_AREA_MISMATCH' } })
    } finally {
      await prisma.building.deleteMany({ where: { areaId: other.id } })
      await prisma.area.delete({ where: { id: other.id } })
    }
  })

  it('a linked place moved ~5 km into another area is a 400; the same move after buildingId: null is fine', async () => {
    const other = await prisma.area.create({
      data: {
        slug: `bld3-${suffix}`,
        slugAr: `bld3-ar-${suffix}`,
        nameAr: 'ثالثة',
        nameEn: 'Third',
        lat: LAT + 0.045,
        lng: LNG,
        radiusKm: 2,
        status: AreaStatus.LIVE,
      },
      select: { id: true },
    })
    try {
      const b = await makeBuilding()
      const id = await makePlace({ lat: b.lat, lng: b.lng })
      await places.update(id, { buildingId: b.id })
      const areas = (places as unknown as { area: { containing: jest.Mock } })
        .area
      areas.containing.mockResolvedValueOnce(other.id)
      await expect(
        places.update(id, { lat: LAT + 0.045, lng: LNG }),
      ).rejects.toMatchObject({ response: { code: 'BUILDING_AREA_MISMATCH' } })
      expect(
        await prisma.place.findUniqueOrThrow({
          where: { id },
          select: { lat: true, areaId: true },
        }),
      ).toEqual({ lat: b.lat, areaId })
      areas.containing.mockResolvedValueOnce(other.id)
      await places.update(id, { buildingId: null, lat: LAT + 0.045, lng: LNG })
      expect(
        await prisma.place.findUniqueOrThrow({
          where: { id },
          select: { lat: true, areaId: true, buildingId: true },
        }),
      ).toEqual({ lat: LAT + 0.045, areaId: other.id, buildingId: null })
    } finally {
      await prisma.placeChange.deleteMany({
        where: { place: { areaId: other.id } },
      })
      await prisma.place.deleteMany({ where: { areaId: other.id } })
      await prisma.area.delete({ where: { id: other.id } })
    }
  })

  it('deleting a floor (or unit, or entrance) a place uses is a 409; unused ones delete; buildingId: null clears the rest', async () => {
    const b = await makeBuilding()
    const f = await buildings.createFloor(b.id, { level: 3 }, admin)
    const u = await buildings.createUnit(
      b.id,
      f.id,
      { label: 'محل 3', kind: 'SHOP' },
      admin,
    )
    const e = await buildings.createEntrance(
      b.id,
      { lat: LAT, lng: LNG },
      admin,
    )
    const spare = await buildings.createFloor(b.id, { level: 4 }, admin)
    const id = await makePlace()
    await places.update(id, {
      buildingId: b.id,
      unitId: u.id,
      entranceId: e.id,
    })
    const blocking = await prisma.place.findUniqueOrThrow({
      where: { id },
      select: { id: true, name: true, nameAr: true },
    })
    await expect(
      buildings.deleteFloor(b.id, f.id, admin),
    ).rejects.toMatchObject({
      status: 409,
      response: { code: 'FLOOR_IN_USE', places: [blocking] },
    })
    await expect(
      buildings.deleteUnit(b.id, f.id, u.id, admin),
    ).rejects.toMatchObject({
      status: 409,
      response: { code: 'UNIT_IN_USE', places: [blocking] },
    })
    await expect(
      buildings.deleteEntrance(b.id, e.id, admin),
    ).rejects.toMatchObject({
      status: 409,
      response: { code: 'ENTRANCE_IN_USE', places: [blocking] },
    })
    await buildings.deleteFloor(b.id, spare.id, admin)
    expect(await prisma.buildingFloor.count({ where: { id: spare.id } })).toBe(
      0,
    )
    // Unlink: floor, unit and entrance are cleared with the building, then they can go.
    await places.update(id, { buildingId: null })
    expect(
      await prisma.place.findUniqueOrThrow({
        where: { id },
        select: {
          buildingId: true,
          floorId: true,
          unitId: true,
          entranceId: true,
        },
      }),
    ).toEqual({
      buildingId: null,
      floorId: null,
      unitId: null,
      entranceId: null,
    })
    await buildings.deleteFloor(b.id, f.id, admin) // its unit goes with it (cascade)
    expect(await prisma.buildingUnit.count({ where: { id: u.id } })).toBe(0)
    await buildings.deleteEntrance(b.id, e.id, admin)
    const fields = (
      await prisma.placeChange.findMany({ where: { placeId: id } })
    )
      .filter((c) => c.newValue === null)
      .map((c) => c.field)
      .sort()
    expect(fields).toEqual(['buildingId', 'entranceId', 'floorId', 'unitId'])
  })

  it('a 409 names at most 20 blocking places, by name', async () => {
    const b = await makeBuilding()
    const e = await buildings.createEntrance(b.id, { lat: LAT, lng: LNG }, admin)
    for (let i = 0; i < 22; i++) {
      const id = await makePlace({
        name: `Crowd ${String(i).padStart(2, '0')} ${suffix}`,
        entranceId: e.id,
        buildingId: b.id,
      })
      expect(id).toBeTruthy()
    }
    let body: { places: { name: string }[] } | undefined
    try {
      await buildings.deleteEntrance(b.id, e.id, admin)
    } catch (err) {
      body = (err as { response: typeof body }).response
    }
    expect(body?.places).toHaveLength(20)
    expect(body?.places.map((p) => p.name)).toEqual(
      [...(body?.places ?? [])].map((p) => p.name).sort(),
    )
  })

  it('staff list counts floors; detail shows locationVersion and each linked place with its category', async () => {
    const b = await makeBuilding()
    await buildings.createFloor(b.id, { level: 0 }, admin)
    await buildings.createFloor(b.id, { level: 1 }, admin)
    const id = await makePlace({ buildingId: b.id })
    const listed = (
      await buildings.list({ page: 1, pageSize: 100, includeArchived: false })
    ).items.find((x) => x.id === b.id)
    expect(listed?._count).toEqual({ places: 1, entrances: 0, floors: 2 })
    const page = await buildings.findOne(b.id)
    expect(page.locationVersion).toBe(0)
    expect(page).not.toHaveProperty('createdById')
    expect(page).not.toHaveProperty('locationVerifiedById')
    const cat = await prisma.category.findUniqueOrThrow({
      where: { id: categoryId },
      select: { id: true, nameAr: true, nameEn: true, icon: true, colorKey: true },
    })
    expect(page.places.find((p) => p.id === id)?.category).toEqual(cat)
  })

  it('floor uniqueness is (building, level, Arabic label): the same level with another label is allowed, a repeat is a 409', async () => {
    const b = await makeBuilding()
    await buildings.createFloor(b.id, { level: 1 }, admin)
    await buildings.createFloor(b.id, { level: 1, labelAr: 'ميزانين' }, admin)
    await expect(
      buildings.createFloor(b.id, { level: 1 }, admin),
    ).rejects.toMatchObject({ status: 409, response: { code: 'FLOOR_EXISTS' } })
    const f = await buildings.createFloor(b.id, { level: 2 }, admin)
    await buildings.createUnit(b.id, f.id, { label: 'x' }, admin)
    await expect(
      buildings.createUnit(b.id, f.id, { label: 'x' }, admin),
    ).rejects.toMatchObject({ status: 409, response: { code: 'UNIT_EXISTS' } })
  })

  it('archive: 409 while a non-INACTIVE place links; an INACTIVE one does not block; archived buildings cannot be newly linked; restore works; audit rows are written', async () => {
    const b = await makeBuilding()
    const id = await makePlace()
    await places.update(id, { buildingId: b.id })
    await expect(buildings.archive(b.id, admin)).rejects.toMatchObject({
      status: 409,
      response: {
        code: 'BUILDING_HAS_PLACES',
        places: [{ id, name: `Bld ${suffix}`, nameAr: null }],
      },
    })
    await prisma.place.update({
      where: { id },
      data: { branchStatus: 'INACTIVE' },
    })
    const archived = await buildings.archive(b.id, admin)
    expect(archived.archivedAt).toBeInstanceOf(Date)
    // History: the linked place still shows its (archived) building.
    expect(
      (
        (await places.findOne(id, true)) as unknown as {
          building: { id: string }
        }
      ).building.id,
    ).toBe(b.id)
    const other = await makePlace()
    await expect(
      places.update(other, { buildingId: b.id }),
    ).rejects.toMatchObject({ response: { code: 'BUILDING_ARCHIVED' } })
    expect(
      (
        await buildings.list({
          page: 1,
          pageSize: 100,
          includeArchived: false,
          area: undefined,
        })
      ).items.some((x) => x.id === b.id),
    ).toBe(false)
    expect(
      (
        await buildings.list({ page: 1, pageSize: 100, includeArchived: true })
      ).items.some((x) => x.id === b.id),
    ).toBe(true)
    await buildings.restore(b.id, admin)
    await places.update(other, { buildingId: b.id })
    const actions = (
      await prisma.auditEvent.findMany({
        where: { entityType: 'building', entityId: b.id },
        orderBy: { at: 'asc' },
      })
    ).map((a) => [a.action, a.actorDomain, a.actorId])
    expect(actions).toEqual([
      ['building.created', 'platform', userId],
      ['building.archived', 'platform', userId],
      ['building.restored', 'platform', userId],
    ])
  })

  it("deleting a building row nulls the places' links (SetNull) and keeps the places", async () => {
    const b = await prisma.building.create({
      data: { areaId, lat: 29.9, lng: 30.9 },
      select: { id: true },
    })
    const id = await makePlace({ buildingId: b.id })
    await prisma.building.delete({ where: { id: b.id } })
    expect(
      await prisma.place.findUniqueOrThrow({
        where: { id },
        select: { buildingId: true },
      }),
    ).toEqual({ buildingId: null })
  })
})
