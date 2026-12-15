import { createHash } from 'node:crypto'
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import {
  ChangeSource,
  EntryStatus,
  LocationSource,
  PlaceSource,
  Prisma,
} from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import type { JwtPayload } from '../auth/jwt-payload'
import { AreaService, PUBLIC_PLACE, PUBLISHED_PLACE } from '../area/area.service'
import { CATEGORY_PUBLIC_SELECT } from '../categories/categories.service'
import {
  LEGACY_COLUMNS,
  asAttributes,
  keepDefined,
} from '../categories/attributes'
import {
  SYSTEM_ACTOR,
  diffFields,
  diffSchedule,
  scheduleValue,
  staffActor,
  type ChangeActor,
} from '../changes/change-diff'
import { ChangesService } from '../changes/changes.service'
import { CreatePlaceDto } from './dto/create-place.dto'
import { UpdatePlaceDto } from './dto/update-place.dto'
import { SetHoursDto } from './dto/hours.dto'
import {
  LEGACY_ONLY,
  PUBLIC_OMIT,
  buildingDetail,
  hoursInclude,
  toExceptionData,
  withOpenStatus,
} from './place-response'
import { placeSearchIdsSql } from './admin-search'
import { PlaceCategoryService, stripLegacy } from './place-category.service'
import { recordDirectMove } from '../location/direct-move'
import { LocationService } from '../location/location.service'
import {
  DUPLICATE_RADIUS_M,
  type DuplicateMatch,
  findDuplicates,
  phoneKey,
} from './duplicates'
import { collectorChecks } from './collector-checks'
import { pinMoveData, pinSource, pointMoved } from './pin'
import {
  LINK_KEYS,
  NO_LINKS,
  assertBuildingArea,
  resolvePlaceLinks,
} from '../buildings/place-links'

export { pinSource }

/** Advisory-lock namespace (first int of the two-int form) for place creates. */
const PLACE_CREATE_LOCK_NS = 4_210_001
/** Lock cell size in degrees (about 550 m): wider than twice the duplicate radius. */
const LOCK_CELL_DEG = 0.005

const lockInt = (key: string): number => createHash('sha1').update(key).digest().readInt32BE(0)

/**
 * Serialises place creates that could be duplicates of each other, for the
 * rest of the transaction (pg_advisory_xact_lock, like DraftsService.create).
 *
 * Why not one lock per staff member: that stops a double tap but not two
 * staff adding the same shop at the same moment, and the second case is the
 * same bug. A duplicate is decided by place, not by person: the same phone
 * anywhere (one lock per phone key), or a similar name within 150 m (one lock
 * per ~550 m grid cell the 150 m circle touches, at most 4, so two pins that
 * straddle a cell edge still meet in a common cell). A double tap is the same
 * point and phone, so it is covered too. Unrelated creates share no key and
 * run in parallel. Locks are taken in ascending lock-int order, so two
 * creates with overlapping sets cannot deadlock, and they are released with
 * the transaction, which holds no network call (only these queries and the
 * inserts) and so stays short.
 */
async function lockPlaceCreate(
  tx: Pick<Prisma.TransactionClient, '$executeRaw'>,
  q: { lat: number; lng: number; phone?: string | null },
): Promise<void> {
  const keys: string[] = []
  const phone = phoneKey(q.phone)
  if (phone) keys.push(`phone:${phone}`)
  const dLat = DUPLICATE_RADIUS_M / 111_000
  const dLng = dLat / Math.max(Math.cos((q.lat * Math.PI) / 180), 0.1)
  const cells = (lo: number, hi: number) => {
    const out: number[] = []
    for (let c = Math.floor(lo / LOCK_CELL_DEG); c <= Math.floor(hi / LOCK_CELL_DEG); c++)
      out.push(c)
    return out
  }
  for (const la of cells(q.lat - dLat, q.lat + dLat))
    for (const lo of cells(q.lng - dLng, q.lng + dLng)) keys.push(`cell:${la}:${lo}`)
  const ints = [...new Set(keys.map(lockInt))].sort((a, b) => a - b)
  for (const n of ints)
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PLACE_CREATE_LOCK_NS}::int, ${n}::int)`
}

/**
 * Places as records: the admin list, one place, create/update/delete,
 * hours, the field tool's "my entries", entry stats and verification.
 * Public discovery lives in PlacesDiscoveryService, data quality in
 * PlacesQaService, likes/saves in PlacesEngagementService.
 */
@Injectable()
export class PlacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly area: AreaService,
    private readonly placeCategory: PlaceCategoryService,
    private readonly changes: ChangesService,
    private readonly location: LocationService,
  ) {}

  private readonly logger = new Logger(PlacesService.name)

  async findAll(
    page = 1,
    pageSize = 20,
    type?: string,
    status?: string,
    search?: string,
    staff = false,
    category?: string,
    legacyOnly = false,
    area?: string,
  ) {
    const skip = (page - 1) * pageSize

    // The public only sees LIVE areas (M1.3); staff see every area and may pick one.
    const where: Prisma.PlaceWhereInput = {
      ...(legacyOnly && LEGACY_ONLY),
      ...(!staff && PUBLIC_PLACE),
      ...(staff && area && { area: { slug: area } }),
    }
    const categoryId = await this.placeCategory.filter({ category, type })
    if (categoryId === null)
      return { items: [], total: 0, page, pageSize, totalPages: 0 }
    if (categoryId) where.categoryId = categoryId
    if (status && status in EntryStatus) {
      where.entryStatus = status as EntryStatus
    }
    if (search) {
      // Spelling-variant match (Arabic forms folded in SQL), then paginate
      // and count over the matching ids so totals stay right.
      const query = placeSearchIdsSql(search)
      if (query) {
        const rows = await this.prisma.$queryRaw<{ id: string }[]>(query)
        where.id = { in: rows.map((r) => r.id) }
      }
    }

    const [items, total] = await Promise.all([
      this.prisma.place.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        omit: staff ? undefined : PUBLIC_OMIT,
        include: { category: { select: CATEGORY_PUBLIC_SELECT } },
      }),
      this.prisma.place.count({ where }),
    ])

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    }
  }

  async findOne(id: string, staff = true) {
    const args = {
      omit: staff ? undefined : PUBLIC_OMIT,
      include: hoursInclude(),
    }
    // The public gets the same 404 for an unpublished place as for an unknown id.
    const place = staff
      ? await this.prisma.place.findUnique({ where: { id }, ...args })
      : await this.prisma.place.findFirst({
          where: { id, ...PUBLISHED_PLACE },
          ...args,
        })
    if (!place) throw new NotFoundException(`Place ${id} not found`)
    return { ...withOpenStatus(place), ...buildingDetail(place) }
  }

  /**
   * Create a place. With `fieldCollected` from a staff caller, the
   * collection metadata comes from the token — the body can't set it.
   */
  async create(
    dto: CreatePlaceDto,
    actor?: JwtPayload,
    opts: { duplicateAware?: boolean } = {},
  ) {
    const {
      hours,
      fieldCollected,
      accuracyM,
      gpsFix,
      confirmNotDuplicate,
      categoryId: _c,
      type: _t,
      attributes: _a,
      areaId: explicitArea,
      buildingId: _b,
      floorId: _f,
      unitId: _u,
      entranceId: _e,
      useBuildingPoint: _p,
      ...rest
    } = dto
    const fields = stripLegacy(rest)
    const category = await this.placeCategory.forWrite(dto)
    if (!category.active)
      throw new BadRequestException('This category is not active')
    // Building links (ADR-052): validated first; `useBuildingPoint` replaces
    // the sent point with the building's (and its pin provenance).
    const links = await resolvePlaceLinks(this.prisma, NO_LINKS, dto)
    const point = links.point ?? dto
    const areaId = await this.area.areaForPlace(point, explicitArea, actor?.role)
    assertBuildingArea(links.building, areaId)
    const collection =
      fieldCollected && actor
        ? {
            source: PlaceSource.FIELD,
            collectedAt: new Date(),
            collectedById: actor.sub,
          }
        : {}
    const by = actor ? staffActor(actor, fieldCollected) : SYSTEM_ACTOR
    // Possible duplicates of the saved pin (BL2b, audit D4). Clients that
    // declared `place-duplicates` get a 409 unless they confirm; the check and
    // the insert then run together under a lock, below. Older clients save as
    // before and the candidates are only recorded in the evidence checks: that
    // lookup is best effort, so a failure never blocks saving (S18).
    const collecting = !!actor && !!fieldCollected
    const lookup = {
      lat: point.lat,
      lng: point.lng,
      name: dto.name,
      nameAr: dto.nameAr,
      phone: dto.phone,
    }
    let candidates: DuplicateMatch[] = []
    if (!opts.duplicateAware && collecting) {
      try {
        candidates = await findDuplicates(this.prisma, lookup)
      } catch (error) {
        // No place data in the log: only the kind of error.
        this.logger.warn(
          `Duplicate lookup failed for a client without place-duplicates: ${error instanceof Error ? error.name : 'unknown error'}`,
        )
      }
    }
    // The place, its business (P1.3: every new place is the first branch of
    // a new business) and its "created" change in one transaction (M1.4).
    const place = await this.prisma.$transaction(async (tx) => {
      if (opts.duplicateAware) {
        await lockPlaceCreate(tx, lookup)
        candidates = await findDuplicates(tx, lookup)
        if (candidates.length > 0 && !confirmNotDuplicate) {
          throw new ConflictException({
            statusCode: 409,
            code: 'POSSIBLE_DUPLICATE',
            message: 'A similar place already exists nearby',
            error: 'Conflict',
            candidates,
          })
        }
      }
      const business = await tx.business.create({
        data: {
          name: dto.name,
          nameAr: dto.nameAr ?? null,
          primaryCategoryId: category.id,
        },
      })
      const created = await tx.place.create({
        data: {
          ...(fields as Prisma.PlaceUncheckedCreateInput),
          businessId: business.id,
          ...this.placeCategory.data(
            category,
            dto as unknown as Record<string, unknown>,
            {},
          ),
          areaId,
          ...collection,
          ...links.data,
          ...(links.point && { lat: links.point.lat, lng: links.point.lng }),
          locationSource:
            links.point?.source ?? pinSource(!!actor && fieldCollected, accuracyM),
          locationAccuracyM: links.point ? links.point.accuracyM : (accuracyM ?? null),
          ...(hours && {
            hours: { create: hours.weekly },
            hoursExceptions: {
              create: (hours.exceptions ?? []).map(toExceptionData),
            },
          }),
        },
        include: hoursInclude(),
      })
      const { name, nameAr, categoryId, areaId: area, lat, lng } = created
      await this.changes.record(tx, created.id, by, [
        {
          field: 'created',
          oldValue: null,
          newValue: { name, nameAr, categoryId, areaId: area, lat, lng },
        },
      ])
      return created
    })
    if (actor && fieldCollected) {
      await this.recordCollectorEvidence(place, actor, {
        fix: opts.duplicateAware ? gpsFix : undefined,
        pinAccuracyM: links.point ? undefined : accuracyM,
        candidates,
        confirmedNotDuplicate: !!confirmNotDuplicate,
        weeklyHoursRows: hours?.weekly?.length ?? 0,
      })
    }
    return withOpenStatus(place)
  }

  /**
   * A collector's new place leaves evidence for the location queue (BL2b,
   * ADR-019): the GPS fix with its automatic checks, and the storefront
   * photo. The fix is evidence only; it never sets the stored point. The
   * checks never block saving, so a failure here is logged, not thrown.
   * Without a raw fix, the evidence is the saved pin with the accuracy older
   * apps send; with neither (a hand-placed pin) there is no GPS claim to
   * record.
   */
  private async recordCollectorEvidence(
    place: {
      id: string
      lat: number
      lng: number
      phone: string | null
      coverImage: string | null
      openHours: string | null
    },
    actor: JwtPayload,
    ctx: {
      fix: CreatePlaceDto['gpsFix']
      pinAccuracyM: number | undefined
      candidates: DuplicateMatch[]
      confirmedNotDuplicate: boolean
      weeklyHoursRows: number
    },
  ) {
    const who = { sub: actor.sub, role: actor.role }
    const target = { type: 'PLACE' as const, id: place.id }
    // One try per submission: a failed GPS record must not drop the photo.
    const submit = async (
      what: string,
      build: () => Parameters<LocationService['submitEvidence']>[0],
    ) => {
      try {
        await this.location.submitEvidence(build(), who)
      } catch (error) {
        this.logger.warn(
          `Collector ${what} evidence for place ${place.id} not recorded: ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }
    if (ctx.fix || ctx.pinAccuracyM !== undefined) {
      const fix = ctx.fix
      await submit('GPS', () => ({
        target,
        kind: 'FIELD_GPS_AT_DOOR',
        source: 'COLLECTOR',
        lat: fix?.lat ?? place.lat,
        lng: fix?.lng ?? place.lng,
        accuracyM: Math.round(fix?.accuracyM ?? ctx.pinAccuracyM ?? 0),
        capturedAt: fix?.at ?? null,
        checks: collectorChecks({
          pin: place,
          fix: fix ?? null,
          pinAccuracyM: ctx.pinAccuracyM,
          coverImage: place.coverImage,
          phone: place.phone,
          openHours: place.openHours,
          weeklyHoursRows: ctx.weeklyHoursRows,
          candidates: ctx.candidates,
          confirmedNotDuplicate: ctx.confirmedNotDuplicate,
        }) as unknown as Prisma.InputJsonValue,
      }))
    }
    if (place.coverImage?.trim()) {
      await submit('photo', () => ({
        target,
        kind: 'STOREFRONT_PHOTO',
        source: 'COLLECTOR',
        photoUrl: place.coverImage as string,
      }))
    }
  }

  /** Staff edit; every changed field is logged with `actor` (M1.4). */
  async update(id: string, dto: UpdatePlaceDto, actor: ChangeActor = SYSTEM_ACTOR) {
    const current = await this.prisma.place.findUnique({ where: { id } })
    if (!current) throw new NotFoundException(`Place ${id} not found`)
    const {
      hours,
      fieldCollected,
      accuracyM,
      categoryId: _c,
      type: _t,
      attributes: _a,
      areaId: explicitArea,
      buildingId: _b,
      floorId: _f,
      unitId: _u,
      entranceId: _e,
      useBuildingPoint: _p,
      ...rest
    } = dto
    const fields = stripLegacy(rest)
    const body = dto as unknown as Record<string, unknown>
    const touchesCategory =
      dto.categoryId !== undefined ||
      dto.type !== undefined ||
      dto.attributes !== undefined ||
      Object.keys(body).some((k) => LEGACY_COLUMNS.has(k))
    let categoryData = {}
    if (touchesCategory) {
      const category = await this.placeCategory.forWrite(
        dto,
        current.categoryId,
      )
      const moved = category.id !== current.categoryId
      // Moving category drops the values the new one doesn't define (the admin confirms first).
      const base = moved
        ? keepDefined(asAttributes(current.attributes), category.attributes)
        : asAttributes(current.attributes)
      categoryData = this.placeCategory.data(category, body, base)
    }
    // Building links (ADR-052): only when the body says something about
    // them. `useBuildingPoint` makes the building's point the place's point,
    // like any other coordinate change below.
    const touchesLinks = LINK_KEYS.some((k) => dto[k] !== undefined)
    const links = touchesLinks
      ? await resolvePlaceLinks(this.prisma, current, dto)
      : null
    const lat = links?.point?.lat ?? dto.lat
    const lng = links?.point?.lng ?? dto.lng
    // Staff may set the area; a moved point follows its new containing area
    // (outside every area it keeps the old one rather than blocking the edit).
    const pinMoved = pointMoved(current, { lat, lng })
    let areaData: { areaId?: string } = {}
    if (explicitArea !== undefined) {
      if (!(await this.area.all()).some((a) => a.id === explicitArea))
        throw new BadRequestException('Unknown area')
      areaData = { areaId: explicitArea }
    } else if (pinMoved) {
      const moved = await this.area.containing({
        lat: lat ?? current.lat,
        lng: lng ?? current.lng,
      })
      if (moved) areaData = { areaId: moved }
    }
    // A building link needs the same area as the place (checked once the
    // final area is known).
    // The same check runs for a place that stays linked while its point or
    // area changes without any link field in the body.
    const linked =
      links?.building ??
      (!links && current.buildingId && (pinMoved || explicitArea !== undefined)
        ? await this.prisma.building.findUnique({
            where: { id: current.buildingId },
            select: { areaId: true },
          })
        : null)
    assertBuildingArea(linked, areaData.areaId ?? current.areaId)
    // A moved pin (compared with the stored point, not mere presence) gets
    // new provenance and a version bump, and is no longer the verified pin.
    // Without a move, `accuracyM` is ignored and the state is untouched.
    const pinData = pinMoved
      ? links?.point
        ? pinMoveData(current, links.point.source, links.point.accuracyM)
        : pinMoveData(current, pinSource(fieldCollected, accuracyM), accuracyM)
      : {}
    const data = {
      ...(fields as Prisma.PlaceUncheckedUpdateInput),
      ...categoryData,
      ...areaData,
      ...links?.data,
      ...(links?.point && { lat: links.point.lat, lng: links.point.lng }),
      ...pinData,
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.place.update({ where: { id }, data })
      await this.changes.record(tx, id, actor, diffFields(current, data))
      // The location history stays complete: a direct staff move is ACCEPTED evidence (BL2a).
      if (pinMoved && actor.source !== ChangeSource.OWNER)
        await recordDirectMove(tx, { type: 'PLACE', id }, {
          from: current,
          to: { lat, lng },
          fieldGps: !links?.point && data.locationSource === LocationSource.FIELD_GPS,
          accuracyM,
          actorId: actor.id,
        })
    })
    return hours ? this.setHours(id, hours, actor) : this.findOne(id)
  }

  /**
   * Replace a place's whole schedule (weekly rows and exceptions). Logged
   * as one `hours` change with the old and new schedules.
   */
  async setHours(id: string, dto: SetHoursDto, actor: ChangeActor = SYSTEM_ACTOR) {
    const current = await this.prisma.place.findUnique({
      where: { id },
      select: { hours: true, hoursExceptions: true },
    })
    if (!current) throw new NotFoundException(`Place ${id} not found`)
    const exceptions = (dto.exceptions ?? []).map(toExceptionData)
    const before = scheduleValue(current.hours, current.hoursExceptions)
    const after = scheduleValue(dto.weekly, exceptions)
    await this.prisma.$transaction(async (tx) => {
      await tx.placeHours.deleteMany({ where: { placeId: id } })
      await tx.placeHoursException.deleteMany({ where: { placeId: id } })
      await tx.placeHours.createMany({
        data: dto.weekly.map((r) => ({ ...r, placeId: id })),
      })
      await tx.placeHoursException.createMany({
        data: exceptions.map((e) => ({ ...e, placeId: id })),
      })
      await this.changes.record(tx, id, actor, diffSchedule(before, after))
    })
    return this.findOne(id)
  }

  /** Places this staff member collected recently (field tool "my entries"). */
  async findMine(userId: string, since?: Date, legacyOnly = false) {
    const items = await this.prisma.place.findMany({
      where: {
        ...(legacyOnly && LEGACY_ONLY),
        collectedById: userId,
        createdAt: { gte: since ?? new Date(Date.now() - 7 * 86_400_000) },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: hoursInclude(),
    })
    return { items: items.map(withOpenStatus) }
  }

  async remove(id: string) {
    await this.findOne(id) // throws if not found
    return this.prisma.place.delete({ where: { id } })
  }

  async getStats() {
    const [total, complete, inProgress, needsReview] = await Promise.all([
      this.prisma.place.count(),
      this.prisma.place.count({ where: { entryStatus: 'COMPLETE' } }),
      this.prisma.place.count({ where: { entryStatus: 'IN_PROGRESS' } }),
      this.prisma.place.count({ where: { entryStatus: 'NEEDS_REVIEW' } }),
    ])

    return { total, complete, inProgress, needsReview }
  }

  /** Staff checked this place just now. */
  async verify(id: string, actor: ChangeActor = SYSTEM_ACTOR) {
    const current = await this.prisma.place.findUnique({
      where: { id },
      select: { verifiedAt: true },
    })
    if (!current) throw new NotFoundException(`Place ${id} not found`)
    const data = { verifiedAt: new Date() }
    await this.prisma.$transaction(async (tx) => {
      await tx.place.update({ where: { id }, data })
      await this.changes.record(tx, id, actor, diffFields(current, data))
    })
    return this.findOne(id)
  }
}
