import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { BranchStatus, LocationSource, Prisma } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { AreaService } from '../area/area.service'
import { audit, type Actor } from '../business/memberships'
import type { JwtPayload } from '../auth/jwt-payload'
import { recordDirectMove } from '../location/direct-move'
import { pinMoveData, pinSource, pointMoved } from '../places/pin'
import { bad } from './place-links'
import type {
  BuildingListQueryDto,
  BuildingNearbyQueryDto,
  CreateBuildingDto,
  CreateEntranceDto,
  CreateFloorDto,
  CreateUnitDto,
  UpdateBuildingDto,
  UpdateEntranceDto,
  UpdateFloorDto,
  UpdateUnitDto,
} from './dto/building.dto'

/** A new building within this many metres of another needs `confirmNew`. */
export const DUPLICATE_RADIUS_M = 25
const NEARBY_LIMIT = 20
/** A delete/archive 409 names at most this many blocking places. */
const BLOCKING_PLACES_LIMIT = 20

/** Columns never sent to a client: who created or verified, the lock counter. */
const INTERNAL = {
  createdById: true,
  locationVerifiedById: true,
  locationVersion: true,
} as const

const actorOf = (user: Pick<JwtPayload, 'sub'>): Actor => ({
  id: user.sub,
  domain: 'platform',
})

/** Audit before/after: plain JSON of a row, without the internals. */
const snapshot = (row: object) => {
  const { createdById, locationVerifiedById, locationVersion, ...rest } =
    row as Record<string, unknown>
  void createdById
  void locationVerifiedById
  void locationVersion
  return JSON.parse(JSON.stringify(rest)) as object
}

/** The places that block a delete or archive: id and names, at most 20, by name. */
const blockingPlaces = (tx: Prisma.TransactionClient, where: Prisma.PlaceWhereInput) =>
  tx.place.findMany({
    where,
    select: { id: true, name: true, nameAr: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take: BLOCKING_PLACES_LIMIT,
  })

const isUnique = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002'

/**
 * Buildings and what is inside them (ADR-052, BL1.5): the building record,
 * its entrances, floors and units. Staff only; the public sees buildings
 * only through a place's `building`, `floor`, `unit`, `entrance` and
 * `navigation`. Every write is audited (AuditEvent, actorDomain 'platform').
 */
@Injectable()
export class BuildingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly area: AreaService,
  ) {}

  // ---- reads ----------------------------------------------------------

  async list(q: BuildingListQueryDto) {
    const search = q.q?.trim()
    const where: Prisma.BuildingWhereInput = {
      ...(!q.includeArchived && { archivedAt: null }),
      ...(q.area && { area: { slug: q.area } }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { nameAr: { contains: search, mode: 'insensitive' } },
          { street: { contains: search, mode: 'insensitive' } },
          { streetAr: { contains: search, mode: 'insensitive' } },
          { buildingNumber: { contains: search, mode: 'insensitive' } },
          { landmark: { contains: search, mode: 'insensitive' } },
          { landmarkAr: { contains: search, mode: 'insensitive' } },
        ],
      }),
    }
    const [items, total] = await Promise.all([
      this.prisma.building.findMany({
        where,
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        omit: INTERNAL,
        include: { _count: { select: { places: true, entrances: true, floors: true } } },
      }),
      this.prisma.building.count({ where }),
    ])
    return {
      items,
      total,
      page: q.page,
      pageSize: q.pageSize,
      totalPages: Math.ceil(total / q.pageSize),
    }
  }

  /** Non-archived buildings within `radiusM` of a point, nearest first. */
  async nearby(q: Pick<BuildingNearbyQueryDto, 'lat' | 'lng' | 'radiusM'>) {
    return { items: await this.nearbyRows(this.prisma, q) }
  }

  private async nearbyRows(
    db: Pick<PrismaService, '$queryRaw' | 'building'>,
    q: Pick<BuildingNearbyQueryDto, 'lat' | 'lng' | 'radiusM'>,
  ) {
    // Sphere maths (use_spheroid = false), as for places (BL1.3); the GiST
    // index serves ST_DWithin and `<->`.
    const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${q.lng}, ${q.lat}), 4326)::geography`
    const rows = await db.$queryRaw<{ id: string; distanceM: number }[]>(Prisma.sql`
      SELECT id, ST_Distance(geo, ${point}, false) AS "distanceM"
      FROM "Building"
      WHERE "archivedAt" IS NULL AND ST_DWithin(geo, ${point}, ${q.radiusM}, false)
      ORDER BY geo <-> ${point}, id
      LIMIT ${NEARBY_LIMIT}
    `)
    if (rows.length === 0) return []
    const buildings = await db.building.findMany({
      where: { id: { in: rows.map((r) => r.id) } },
      omit: INTERNAL,
    })
    const byId = new Map(buildings.map((b) => [b.id, b]))
    return rows.flatMap((r) => {
      const b = byId.get(r.id)
      return b ? [{ ...b, distanceM: Math.round(r.distanceM * 10) / 10 }] : []
    })
  }

  async findOne(id: string) {
    const b = await this.prisma.building.findUnique({
      where: { id },
      // `locationVersion` (the lock counter) is shown to staff in the location-state block.
      omit: { createdById: true, locationVerifiedById: true },
      include: {
        entrances: {
          omit: { locationVerifiedById: true, locationVersion: true },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        },
        floors: {
          orderBy: [{ level: 'asc' }, { sort: 'asc' }, { id: 'asc' }],
          include: { units: { orderBy: [{ label: 'asc' }, { id: 'asc' }] } },
        },
        places: {
          select: {
            id: true,
            name: true,
            nameAr: true,
            branchStatus: true,
            floorId: true,
            unitId: true,
            entranceId: true,
            category: { select: { id: true, nameAr: true, nameEn: true, icon: true, colorKey: true } },
          },
          orderBy: { name: 'asc' },
        },
      },
    })
    if (!b) throw new NotFoundException(`Building ${id} not found`)
    return b
  }

  // ---- building -------------------------------------------------------

  async create(dto: CreateBuildingDto, user: JwtPayload) {
    const { confirmNew, accuracyM, fieldCollected, areaId: explicitArea, ...fields } = dto
    const areaId = await this.area.areaForPlace(dto, explicitArea, user.role)
    return this.prisma.$transaction(async (tx) => {
      // The duplicate guard: another building within 25 m is a 409 with the
      // candidates, unless the caller says this one is really different.
      if (!confirmNew) {
        const candidates = await this.nearbyRows(tx, {
          lat: dto.lat,
          lng: dto.lng,
          radiusM: DUPLICATE_RADIUS_M,
        })
        if (candidates.length > 0)
          throw new ConflictException({
            statusCode: 409,
            code: 'NEARBY_BUILDINGS',
            message: 'A building already exists within 25 m',
            candidates,
          })
      }
      const created = await tx.building.create({
        data: {
          ...fields,
          areaId,
          locationSource: pinSource(fieldCollected, accuracyM),
          locationAccuracyM: accuracyM ?? null,
          createdById: user.sub,
        },
        omit: INTERNAL,
      })
      await audit(tx, actorOf(user), 'building.created', { type: 'building', id: created.id }, { after: snapshot(created) })
      return created
    })
  }

  async update(id: string, dto: UpdateBuildingDto, user: JwtPayload) {
    const current = await this.prisma.building.findUnique({ where: { id } })
    if (!current) throw new NotFoundException(`Building ${id} not found`)
    const { accuracyM, fieldCollected, ...fields } = dto
    const moved = pointMoved(current, dto)
    let areaData: { areaId?: string } = {}
    if (moved) {
      const containing = await this.area.containing({
        lat: dto.lat ?? current.lat,
        lng: dto.lng ?? current.lng,
      })
      // Outside every area it keeps the old one (as a place does).
      if (containing && containing !== current.areaId) areaData = { areaId: containing }
    }
    return this.prisma.$transaction(async (tx) => {
      if (areaData.areaId) {
        // Places must stay in their building's area.
        const linked = await tx.place.count({ where: { buildingId: id } })
        if (linked > 0)
          throw bad('BUILDING_AREA_HAS_PLACES', 'The new point is in another area but places are linked to this building')
      }
      const updated = await tx.building.update({
        where: { id },
        data: {
          ...fields,
          ...areaData,
          ...(moved && pinMoveData(current, pinSource(fieldCollected, accuracyM), accuracyM)),
        },
        omit: INTERNAL,
      })
      await audit(tx, actorOf(user), 'building.updated', { type: 'building', id }, { before: snapshot(current), after: snapshot(updated) })
      if (moved)
        await recordDirectMove(tx, { type: 'BUILDING', id }, {
          from: current,
          to: dto,
          fieldGps: pinSource(fieldCollected, accuracyM) === LocationSource.FIELD_GPS,
          accuracyM,
          actorId: user.sub,
        })
      return updated
    })
  }

  /** 409 while any place that is not INACTIVE still links to it. */
  async archive(id: string, user: JwtPayload) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.building.findUnique({ where: { id }, omit: INTERNAL })
      if (!current) throw new NotFoundException(`Building ${id} not found`)
      if (current.archivedAt) return current
      const live = await blockingPlaces(tx, {
        buildingId: id,
        branchStatus: { not: BranchStatus.INACTIVE },
      })
      if (live.length > 0)
        throw new ConflictException({
          statusCode: 409,
          code: 'BUILDING_HAS_PLACES',
          message: 'Places that are not inactive still link to this building',
          places: live,
        })
      const updated = await tx.building.update({
        where: { id },
        data: { archivedAt: new Date() },
        omit: INTERNAL,
      })
      await audit(tx, actorOf(user), 'building.archived', { type: 'building', id }, { before: snapshot(current), after: snapshot(updated) })
      return updated
    })
  }

  async restore(id: string, user: JwtPayload) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.building.findUnique({ where: { id }, omit: INTERNAL })
      if (!current) throw new NotFoundException(`Building ${id} not found`)
      if (!current.archivedAt) return current
      const updated = await tx.building.update({
        where: { id },
        data: { archivedAt: null },
        omit: INTERNAL,
      })
      await audit(tx, actorOf(user), 'building.restored', { type: 'building', id }, { before: snapshot(current), after: snapshot(updated) })
      return updated
    })
  }

  // ---- entrances ------------------------------------------------------

  private async requireBuilding(tx: Prisma.TransactionClient, id: string) {
    const b = await tx.building.findUnique({ where: { id }, select: { id: true } })
    if (!b) throw new NotFoundException(`Building ${id} not found`)
  }

  private async requireEntrance(tx: Prisma.TransactionClient, buildingId: string, entranceId: string) {
    const e = await tx.buildingEntrance.findFirst({ where: { id: entranceId, buildingId } })
    if (!e) throw new NotFoundException(`Entrance ${entranceId} not found`)
    return e
  }

  /** One primary per building: clear the flag on the others first. */
  private clearOtherPrimaries(tx: Prisma.TransactionClient, buildingId: string, keepId?: string) {
    return tx.buildingEntrance.updateMany({
      where: { buildingId, isPrimary: true, ...(keepId && { id: { not: keepId } }) },
      data: { isPrimary: false },
    })
  }

  async createEntrance(buildingId: string, dto: CreateEntranceDto, user: JwtPayload) {
    const { accuracyM, fieldCollected, ...fields } = dto
    return this.prisma.$transaction(async (tx) => {
      await this.requireBuilding(tx, buildingId)
      if (dto.isPrimary) await this.clearOtherPrimaries(tx, buildingId)
      const created = await tx.buildingEntrance.create({
        data: {
          ...fields,
          buildingId,
          locationSource: pinSource(fieldCollected, accuracyM),
          locationAccuracyM: accuracyM ?? null,
        },
        omit: { locationVerifiedById: true, locationVersion: true },
      })
      await audit(tx, actorOf(user), 'building_entrance.created', { type: 'building_entrance', id: created.id }, { after: snapshot(created) })
      return created
    })
  }

  async updateEntrance(buildingId: string, entranceId: string, dto: UpdateEntranceDto, user: JwtPayload) {
    const { accuracyM, fieldCollected, ...fields } = dto
    return this.prisma.$transaction(async (tx) => {
      const current = await this.requireEntrance(tx, buildingId, entranceId)
      if (dto.isPrimary) await this.clearOtherPrimaries(tx, buildingId, entranceId)
      const moved = pointMoved(current, dto)
      const updated = await tx.buildingEntrance.update({
        where: { id: entranceId },
        data: {
          ...fields,
          ...(moved && pinMoveData(current, pinSource(fieldCollected, accuracyM), accuracyM)),
        },
        omit: { locationVerifiedById: true, locationVersion: true },
      })
      await audit(tx, actorOf(user), 'building_entrance.updated', { type: 'building_entrance', id: entranceId }, { before: snapshot(current), after: snapshot(updated) })
      if (moved)
        await recordDirectMove(tx, { type: 'ENTRANCE', id: entranceId }, {
          from: current,
          to: dto,
          fieldGps: pinSource(fieldCollected, accuracyM) === LocationSource.FIELD_GPS,
          accuracyM,
          actorId: user.sub,
        })
      return updated
    })
  }

  async deleteEntrance(buildingId: string, entranceId: string, user: JwtPayload) {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.requireEntrance(tx, buildingId, entranceId)
      const using = await blockingPlaces(tx, { entranceId })
      if (using.length > 0)
        throw new ConflictException({ statusCode: 409, code: 'ENTRANCE_IN_USE', message: 'A place uses this entrance', places: using })
      await tx.buildingEntrance.delete({ where: { id: entranceId } })
      await audit(tx, actorOf(user), 'building_entrance.deleted', { type: 'building_entrance', id: entranceId }, { before: snapshot(current) })
      return { id: entranceId }
    })
  }

  // ---- floors ---------------------------------------------------------

  private async requireFloor(tx: Prisma.TransactionClient, buildingId: string, floorId: string) {
    const f = await tx.buildingFloor.findFirst({ where: { id: floorId, buildingId } })
    if (!f) throw new NotFoundException(`Floor ${floorId} not found`)
    return f
  }

  private floorExists() {
    return new ConflictException({
      statusCode: 409,
      code: 'FLOOR_EXISTS',
      message: 'This building already has a floor with this level and Arabic label',
    })
  }

  async createFloor(buildingId: string, dto: CreateFloorDto, user: JwtPayload) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.requireBuilding(tx, buildingId)
        const created = await tx.buildingFloor.create({
          data: { ...dto, buildingId },
        })
        await audit(tx, actorOf(user), 'building_floor.created', { type: 'building_floor', id: created.id }, { after: snapshot(created) })
        return created
      })
    } catch (e) {
      throw isUnique(e) ? this.floorExists() : e
    }
  }

  async updateFloor(buildingId: string, floorId: string, dto: UpdateFloorDto, user: JwtPayload) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const current = await this.requireFloor(tx, buildingId, floorId)
        const updated = await tx.buildingFloor.update({ where: { id: floorId }, data: dto })
        await audit(tx, actorOf(user), 'building_floor.updated', { type: 'building_floor', id: floorId }, { before: snapshot(current), after: snapshot(updated) })
        return updated
      })
    } catch (e) {
      throw isUnique(e) ? this.floorExists() : e
    }
  }

  /** 409 while a place sits on the floor (or on one of its units). */
  async deleteFloor(buildingId: string, floorId: string, user: JwtPayload) {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.requireFloor(tx, buildingId, floorId)
      const used = await blockingPlaces(tx, { OR: [{ floorId }, { unit: { floorId } }] })
      if (used.length > 0)
        throw new ConflictException({ statusCode: 409, code: 'FLOOR_IN_USE', message: 'A place uses this floor or one of its units', places: used })
      await tx.buildingFloor.delete({ where: { id: floorId } })
      await audit(tx, actorOf(user), 'building_floor.deleted', { type: 'building_floor', id: floorId }, { before: snapshot(current) })
      return { id: floorId }
    })
  }

  // ---- units ----------------------------------------------------------

  private async requireUnit(tx: Prisma.TransactionClient, buildingId: string, floorId: string, unitId: string) {
    const u = await tx.buildingUnit.findFirst({
      where: { id: unitId, floorId, floor: { buildingId } },
    })
    if (!u) throw new NotFoundException(`Unit ${unitId} not found`)
    return u
  }

  private unitExists() {
    return new ConflictException({
      statusCode: 409,
      code: 'UNIT_EXISTS',
      message: 'This floor already has a unit with this label',
    })
  }

  async createUnit(buildingId: string, floorId: string, dto: CreateUnitDto, user: JwtPayload) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.requireFloor(tx, buildingId, floorId)
        const created = await tx.buildingUnit.create({ data: { ...dto, floorId } })
        await audit(tx, actorOf(user), 'building_unit.created', { type: 'building_unit', id: created.id }, { after: snapshot(created) })
        return created
      })
    } catch (e) {
      throw isUnique(e) ? this.unitExists() : e
    }
  }

  async updateUnit(buildingId: string, floorId: string, unitId: string, dto: UpdateUnitDto, user: JwtPayload) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const current = await this.requireUnit(tx, buildingId, floorId, unitId)
        const updated = await tx.buildingUnit.update({ where: { id: unitId }, data: dto })
        await audit(tx, actorOf(user), 'building_unit.updated', { type: 'building_unit', id: unitId }, { before: snapshot(current), after: snapshot(updated) })
        return updated
      })
    } catch (e) {
      throw isUnique(e) ? this.unitExists() : e
    }
  }

  async deleteUnit(buildingId: string, floorId: string, unitId: string, user: JwtPayload) {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.requireUnit(tx, buildingId, floorId, unitId)
      const using = await blockingPlaces(tx, { unitId })
      if (using.length > 0)
        throw new ConflictException({ statusCode: 409, code: 'UNIT_IN_USE', message: 'A place uses this unit', places: using })
      await tx.buildingUnit.delete({ where: { id: unitId } })
      await audit(tx, actorOf(user), 'building_unit.deleted', { type: 'building_unit', id: unitId }, { before: snapshot(current) })
      return { id: unitId }
    })
  }
}
