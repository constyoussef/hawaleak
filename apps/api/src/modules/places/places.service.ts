import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { PrismaService } from '../../prisma.service'
import { CreatePlaceDto } from './dto/create-place.dto'
import { UpdatePlaceDto } from './dto/update-place.dto'
import { EntryStatus, PlaceSource, PlaceType, Prisma } from '@prisma/client'
import type { JwtPayload } from '../auth/jwt-payload'
import { HoursExceptionDto, SetHoursDto } from './dto/hours.dto'
import { applyOverride, HoursExceptionRow, HoursRow, openStatus } from './hours'
import {
  BrowseQueryDto,
  NearbyQueryDto,
  QaQueryDto,
  ReelsQueryDto,
  TrendingQueryDto,
} from './dto/public-query.dto'
import { AreaService, LIVE_AREA } from '../area/area.service'
import { EARTH_RADIUS_KM, haversineKm } from './geo'
import { browsePlaces, isAlwaysOpen } from './browse'
import {
  attributeWords,
  categoryWords,
  matchPlace,
  type SearchMatch,
} from './search'
import {
  CATEGORY_PUBLIC_SELECT,
  CategoriesService,
  type CategoryWithAttributes,
} from '../categories/categories.service'
import {
  LEGACY_COLUMNS,
  asAttributes,
  attributesFromLegacy,
  keepDefined,
  legacyColumnsFrom,
  mergeAttributes,
  optionsOf,
  validateAttributes,
  type AttributeValue,
} from '../categories/attributes'

/** `attr.<key>=<value>` browse filters, from the raw query string. */
export type AttributeFilters = Record<string, string>

@Injectable()
export class PlacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly area: AreaService,
    private readonly categories: CategoriesService,
  ) {}

  /**
   * Category filter from `category` (slug) or legacy `type`. undefined = no
   * filter; null = nothing can match (unknown slug or type).
   */
  private async categoryFilter(q: {
    category?: string
    type?: string
  }): Promise<string | null | undefined> {
    if (q.category)
      return (await this.categories.bySlug(q.category))?.id ?? null
    if (q.type) {
      if (!(q.type in PlaceType)) return null
      return (
        (await this.categories.byLegacyType(q.type as PlaceType))?.id ?? null
      )
    }
    return undefined
  }

  /**
   * The category a write targets: `categoryId`, else the legacy `type`, else
   * (updates) the current one.
   */
  private async resolveCategory(
    dto: { categoryId?: string; type?: string },
    currentId?: string,
  ): Promise<CategoryWithAttributes> {
    if (dto.categoryId) return this.categories.byId(dto.categoryId)
    if (dto.type) {
      if (!(dto.type in PlaceType))
        throw new BadRequestException(`Unknown place type "${dto.type}"`)
      const legacy = await this.categories.byLegacyType(dto.type as PlaceType)
      if (!legacy)
        throw new BadRequestException(`No category for type "${dto.type}"`)
      return legacy
    }
    if (currentId) return this.categories.byId(currentId)
    throw new BadRequestException('categoryId (or type) is required')
  }

  /**
   * Category + attribute columns for a write. Legacy type-specific fields in
   * the body are mapped onto attributes (compat), explicit `attributes` are
   * validated against the category's active definitions, and for the six
   * built-in categories the legacy columns are rewritten from the result so
   * installed apps keep reading them.
   */
  private categoryData(
    category: CategoryWithAttributes,
    body: Record<string, unknown>,
    current: Record<string, AttributeValue>,
  ) {
    const changes = {
      ...attributesFromLegacy(category.legacyType, body),
      ...validateAttributes(category.attributes, body.attributes),
    }
    const attributes = mergeAttributes(current, changes)
    return {
      categoryId: category.id,
      type: category.legacyType,
      attributes: attributes as Prisma.InputJsonValue,
      ...legacyColumnsFrom(category.legacyType, attributes),
    }
  }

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
      ...(!staff && LIVE_AREA),
      ...(staff && area && { area: { slug: area } }),
    }
    const categoryId = await this.categoryFilter({ category, type })
    if (categoryId === null)
      return { items: [], total: 0, page, pageSize, totalPages: 0 }
    if (categoryId) where.categoryId = categoryId
    if (status && status in EntryStatus) {
      where.entryStatus = status as EntryStatus
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { nameAr: { contains: search, mode: 'insensitive' } },
      ]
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
    const place = await this.prisma.place.findUnique({
      where: { id },
      omit: staff ? undefined : PUBLIC_OMIT,
      include: hoursInclude(),
    })
    if (!place) throw new NotFoundException(`Place ${id} not found`)
    return withOpenStatus(place)
  }

  /**
   * Create a place. With `fieldCollected` from a staff caller, the
   * collection metadata comes from the token — the body can't set it.
   */
  async create(dto: CreatePlaceDto, actor?: JwtPayload) {
    const {
      hours,
      fieldCollected,
      categoryId: _c,
      type: _t,
      attributes: _a,
      areaId: explicitArea,
      ...rest
    } = dto
    const fields = stripLegacy(rest)
    const category = await this.resolveCategory(dto)
    if (!category.active)
      throw new BadRequestException('This category is not active')
    const areaId = await this.area.areaForPlace(dto, explicitArea, actor?.role)
    const collection =
      fieldCollected && actor
        ? {
            source: PlaceSource.FIELD,
            collectedAt: new Date(),
            collectedById: actor.sub,
          }
        : {}
    const place = await this.prisma.place.create({
      data: {
        ...(fields as Prisma.PlaceUncheckedCreateInput),
        ...this.categoryData(
          category,
          dto as unknown as Record<string, unknown>,
          {},
        ),
        areaId,
        ...collection,
        ...(hours && {
          hours: { create: hours.weekly },
          hoursExceptions: {
            create: (hours.exceptions ?? []).map(toExceptionData),
          },
        }),
      },
      include: hoursInclude(),
    })
    return withOpenStatus(place)
  }

  async update(id: string, dto: UpdatePlaceDto) {
    const current = await this.prisma.place.findUnique({
      where: { id },
      select: { categoryId: true, attributes: true, lat: true, lng: true },
    })
    if (!current) throw new NotFoundException(`Place ${id} not found`)
    const {
      hours,
      fieldCollected: _ignored,
      categoryId: _c,
      type: _t,
      attributes: _a,
      areaId: explicitArea,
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
      const category = await this.resolveCategory(dto, current.categoryId)
      const moved = category.id !== current.categoryId
      // Moving category drops the values the new one doesn't define (the admin confirms first).
      const base = moved
        ? keepDefined(asAttributes(current.attributes), category.attributes)
        : asAttributes(current.attributes)
      categoryData = this.categoryData(category, body, base)
    }
    // Staff may set the area; a moved point follows its new containing area
    // (outside every area it keeps the old one rather than blocking the edit).
    let areaData = {}
    if (explicitArea !== undefined) {
      if (!(await this.area.all()).some((a) => a.id === explicitArea))
        throw new BadRequestException('Unknown area')
      areaData = { areaId: explicitArea }
    } else if (
      (dto.lat !== undefined && dto.lat !== current.lat) ||
      (dto.lng !== undefined && dto.lng !== current.lng)
    ) {
      const moved = await this.area.containing({
        lat: dto.lat ?? current.lat,
        lng: dto.lng ?? current.lng,
      })
      if (moved) areaData = { areaId: moved }
    }
    await this.prisma.place.update({
      where: { id },
      data: {
        ...(fields as Prisma.PlaceUncheckedUpdateInput),
        ...categoryData,
        ...areaData,
      },
    })
    return hours ? this.setHours(id, hours) : this.findOne(id)
  }

  /** Replace a place's whole schedule (weekly rows and exceptions). */
  async setHours(id: string, dto: SetHoursDto) {
    await this.findOne(id)
    await this.prisma.$transaction([
      this.prisma.placeHours.deleteMany({ where: { placeId: id } }),
      this.prisma.placeHoursException.deleteMany({ where: { placeId: id } }),
      this.prisma.placeHours.createMany({
        data: dto.weekly.map((r) => ({ ...r, placeId: id })),
      }),
      this.prisma.placeHoursException.createMany({
        data: (dto.exceptions ?? []).map((e) => ({
          ...toExceptionData(e),
          placeId: id,
        })),
      }),
    ])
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

  /** Places within `radiusKm` of a point, nearest first, with `distanceKm`. */
  async findNearby(q: NearbyQueryDto, legacyOnly = false, staff = false) {
    const categoryId = await this.categoryFilter(q)
    if (categoryId === null) return { items: [] }
    const rows = await this.prisma.$queryRaw<
      { id: string; distanceKm: number }[]
    >(Prisma.sql`
      SELECT id, "distanceKm" FROM (
        SELECT id, (${EARTH_RADIUS_KM} * acos(least(1,
          cos(radians(${q.lat})) * cos(radians(lat)) * cos(radians(lng) - radians(${q.lng}))
          + sin(radians(${q.lat})) * sin(radians(lat))
        ))) AS "distanceKm"
        FROM "Place"
        WHERE TRUE
        ${categoryId ? Prisma.sql`AND "categoryId" = ${categoryId}` : Prisma.empty}
        ${legacyOnly ? Prisma.sql`AND type IS NOT NULL` : Prisma.empty}
        ${staff ? Prisma.empty : Prisma.sql`AND "areaId" IN (SELECT id FROM "Area" WHERE status = 'LIVE')`}
      ) AS d
      WHERE "distanceKm" <= ${q.radiusKm}
      ORDER BY "distanceKm" ASC
      LIMIT ${q.limit}
    `)
    if (rows.length === 0) return { items: [] }

    const places = await this.prisma.place.findMany({
      where: { id: { in: rows.map((r) => r.id) } },
      omit: PUBLIC_OMIT,
      include: hoursInclude(),
    })
    const byId = new Map(places.map((p) => [p.id, p]))
    const items = rows.flatMap((r) => {
      const place = byId.get(r.id)
      return place
        ? [{ ...withOpenStatus(place), distanceKm: round1(r.distanceKm) }]
        : []
    })
    return { items }
  }

  /** How far outside the area a user's point may be and still count for distances. */
  private static readonly AREA_MARGIN_KM = 5
  private static readonly BROWSE_CANDIDATE_CAP = 1000

  /** Category list for one area: filtered, open first, nearest or best rated. */
  async browse(
    q: BrowseQueryDto,
    attrFilters: AttributeFilters = {},
    legacyOnly = false,
    staff = false,
  ) {
    if ((q.lat === undefined) !== (q.lng === undefined)) {
      throw new BadRequestException('lat and lng must be sent together')
    }
    const categoryId = await this.categoryFilter(q)
    const empty = {
      items: [],
      total: 0,
      page: q.page,
      pageSize: q.pageSize,
      hasMore: false,
      usedLocation: false,
    }
    if (categoryId === null) return empty
    const attributeWhere = await this.attributeWhere(categoryId, attrFilters)
    const allCategories = new Map(
      (await this.categories.all()).map((c) => [c.id, c]),
    )
    // `?area=` or the legacy default (M1.3); places belong to it by `areaId`.
    const area = await this.area.forQuery(q.area, staff)
    if (!area) return empty
    const text = q.q?.trim()
    const where: Prisma.PlaceWhereInput = {
      areaId: area.id,
      ...(legacyOnly && LEGACY_ONLY),
      ...(categoryId && { categoryId }),
      ...(q.delivery && { hasDelivery: true }),
      ...(attributeWhere.length > 0 && { AND: attributeWhere }),
    }
    // Browse sorts in memory because open status is computed in code (not SQL),
    // which is fine at pilot scale (hundreds of places).
    const rows = await this.prisma.place.findMany({
      where,
      take: PlacesService.BROWSE_CANDIDATE_CAP,
      omit: PUBLIC_OMIT,
      include: {
        ...hoursInclude(),
        // Menu item names are searched, never returned by browse.
        ...(text && { menuItems: { select: { name: true, nameAr: true } } }),
      },
    })
    const inArea = rows
      // Structured hours win; the legacy isOpen24Hours flag only counts without them.
      .filter(
        (p) =>
          !q.open24h ||
          (p.hours.length > 0 ? isAlwaysOpen(p.hours) : p.isOpen24Hours),
      )
    // Search v1 (search.ts): Arabic-normalised, typo-tolerant, over names,
    // type words, cuisine/offerings/menu and district.
    const candidates = inArea.flatMap(({ menuItems, ...p }) => {
      const place: ReturnType<typeof withOpenStatus<typeof p>> & {
        match?: SearchMatch
      } = withOpenStatus(p)
      if (!text) return [place]
      const category = allCategories.get(p.categoryId)
      const match = matchPlace(
        {
          ...p,
          menuItems,
          categoryWords: category ? categoryWords(category) : [],
          attributeWords: category
            ? attributeWords(category.attributes, asAttributes(p.attributes))
            : [],
        },
        text,
      )
      return match ? [{ ...place, match }] : []
    })

    const usedLocation =
      q.lat !== undefined &&
      q.lng !== undefined &&
      haversineKm(area.lat, area.lng, q.lat, q.lng) <=
        area.radiusKm + PlacesService.AREA_MARGIN_KM
    return browsePlaces(candidates, {
      openNow: q.openNow,
      user: usedLocation ? { lat: q.lat!, lng: q.lng! } : null,
      page: q.page,
      pageSize: q.pageSize,
      distanceKm: haversineKm,
    })
  }

  /**
   * `attr.<key>=<value>` filters (M1.2). They need a category (the keys are
   * per category) and only its active, filterable definitions: BOOL takes
   * true/false, CHOICE an option value, MULTI_CHOICE an option value the
   * place's list must contain.
   */
  private async attributeWhere(
    categoryId: string | undefined,
    filters: AttributeFilters,
  ): Promise<Prisma.PlaceWhereInput[]> {
    const entries = Object.entries(filters)
    if (entries.length === 0) return []
    if (!categoryId)
      throw new BadRequestException('Attribute filters need a category')
    const category = await this.categories.byId(categoryId)
    return entries.map(([key, raw]) => {
      const def = category.attributes.find(
        (d) => d.key === key && d.active && d.filterable,
      )
      if (!def) throw new BadRequestException(`Cannot filter by "${key}"`)
      if (def.type === 'BOOL') {
        if (raw !== 'true' && raw !== 'false')
          throw new BadRequestException(`"${key}" takes true or false`)
        return { attributes: { path: [key], equals: raw === 'true' } }
      }
      if (!optionsOf(def).some((o) => o.value === raw))
        throw new BadRequestException(`"${raw}" is not an option of "${key}"`)
      if (def.type === 'CHOICE')
        return { attributes: { path: [key], equals: raw } }
      if (def.type === 'MULTI_CHOICE')
        return { attributes: { path: [key], array_contains: [raw] } }
      throw new BadRequestException(`Cannot filter by "${key}"`)
    })
  }

  /** Data-quality filters. DEMO places are never part of QA. */
  private qaWhere(issue?: QaQueryDto['issue']): Prisma.PlaceWhereInput {
    const base: Prisma.PlaceWhereInput = { source: { not: PlaceSource.DEMO } }
    switch (issue) {
      case 'missingHours':
        return { ...base, hours: { none: {} } }
      case 'missingPhone':
        return { ...base, OR: [{ phone: null }, { phone: '' }] }
      case 'unverified':
        return { ...base, verifiedAt: null }
      case 'stale':
        return {
          ...base,
          updatedAt: { lt: new Date(Date.now() - 30 * 86_400_000) },
        }
      default:
        return base
    }
  }

  async getQaSummary() {
    const [missingHours, missingPhone, unverified, stale, total] =
      await Promise.all([
        this.prisma.place.count({ where: this.qaWhere('missingHours') }),
        this.prisma.place.count({ where: this.qaWhere('missingPhone') }),
        this.prisma.place.count({ where: this.qaWhere('unverified') }),
        this.prisma.place.count({ where: this.qaWhere('stale') }),
        this.prisma.place.count({ where: this.qaWhere() }),
      ])
    return { missingHours, missingPhone, unverified, stale, total }
  }

  async getQaList(q: QaQueryDto) {
    const where = this.qaWhere(q.issue)
    const [items, total] = await Promise.all([
      this.prisma.place.findMany({
        where,
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        orderBy: { updatedAt: 'asc' },
        include: hoursInclude(),
      }),
      this.prisma.place.count({ where }),
    ])
    return {
      items: items.map(withOpenStatus),
      total,
      page: q.page,
      pageSize: q.pageSize,
    }
  }

  /** Staff checked this place just now. */
  async verify(id: string) {
    const exists = await this.prisma.place.findUnique({
      where: { id },
      select: { id: true },
    })
    if (!exists) throw new NotFoundException(`Place ${id} not found`)
    await this.prisma.place.update({
      where: { id },
      data: { verifiedAt: new Date() },
    })
    return this.findOne(id)
  }

  /** Most saved/liked places, best rated first among equals. */
  async findTrending(q: TrendingQueryDto, legacyOnly = false) {
    const categoryId = await this.categoryFilter(q)
    if (categoryId === null) return { items: [] }
    const items = await this.prisma.place.findMany({
      where: {
        ...LIVE_AREA,
        ...(legacyOnly && LEGACY_ONLY),
        ...(categoryId && { categoryId }),
      },
      orderBy: [
        { saveCount: 'desc' },
        { likeCount: 'desc' },
        { rating: 'desc' },
      ],
      take: q.limit,
      omit: PUBLIC_OMIT,
      include: hoursInclude(),
    })
    return { items: items.map(withOpenStatus) }
  }

  /** Reels feed: only places that have a video, newest first. */
  async getReelsFeed(q: ReelsQueryDto, legacyOnly = false) {
    const categoryId = await this.categoryFilter(q)
    if (categoryId === null)
      return { items: [], page: q.page, pageSize: q.pageSize, hasMore: false }
    const where: Prisma.PlaceWhereInput = {
      videoUrl: { not: null },
      ...LIVE_AREA,
      ...(legacyOnly && LEGACY_ONLY),
      ...(categoryId && { categoryId }),
    }
    const skip = (q.page - 1) * q.pageSize
    const [places, total] = await Promise.all([
      this.prisma.place.findMany({
        where,
        skip,
        take: q.pageSize,
        orderBy: { createdAt: 'desc' },
        omit: PUBLIC_OMIT,
        include: hoursInclude(),
      }),
      this.prisma.place.count({ where }),
    ])
    const hasPoint = q.lat !== undefined && q.lng !== undefined
    const items = places.map((p) => {
      const place = withOpenStatus(p)
      return hasPoint
        ? {
            ...place,
            distanceKm: round1(haversineKm(q.lat!, q.lng!, p.lat, p.lng)),
          }
        : place
    })
    return {
      items,
      page: q.page,
      pageSize: q.pageSize,
      hasMore: skip + places.length < total,
    }
  }

  /** Like (`on`) or un-like a place. Counts never drop below zero. */
  setLiked(id: string, on: boolean) {
    return this.bumpCounter(id, 'likeCount', on)
  }

  /** Save (`on`) or un-save a place. Counts never drop below zero. */
  setSaved(id: string, on: boolean) {
    return this.bumpCounter(id, 'saveCount', on)
  }

  private async bumpCounter(
    id: string,
    field: 'likeCount' | 'saveCount',
    on: boolean,
  ) {
    // Existence check only (404 for unknown ids) — no need to load hours here.
    const exists = await this.prisma.place.findUnique({
      where: { id },
      select: { id: true },
    })
    if (!exists) throw new NotFoundException(`Place ${id} not found`)
    if (on) {
      await this.prisma.place.update({
        where: { id },
        data: { [field]: { increment: 1 } },
      })
    } else {
      // Conditional decrement keeps the floor at 0 without a read-modify-write race.
      await this.prisma.place.updateMany({
        where: { id, [field]: { gt: 0 } },
        data: { [field]: { decrement: 1 } },
      })
    }
    const counts = await this.prisma.place.findUniqueOrThrow({
      where: { id },
      select: { likeCount: true, saveCount: true },
    })
    return { id, on, count: counts[field] }
  }
}

/**
 * Places installed apps can render: the six legacy categories (they carry a
 * `type`). See common/client-supports.ts.
 */
export const LEGACY_ONLY = {
  type: { not: null },
} satisfies Prisma.PlaceWhereInput

/** Internal columns never sent to anonymous clients. */
export const PUBLIC_OMIT = {
  notes: true,
  wifiSsid: true,
  entryStatus: true,
  collectedById: true,
  source: true,
} as const

/**
 * What every place response includes: weekly hours + exceptions that still
 * matter (ended yesterday or later), and the category (M1.2).
 */
export const hoursInclude = () =>
  ({
    category: { select: CATEGORY_PUBLIC_SELECT },
    hours: {
      orderBy: [{ weekday: 'asc' as const }, { opensMin: 'asc' as const }],
    },
    hoursExceptions: {
      where: { endsOn: { gte: new Date(Date.now() - 86_400_000) } },
      orderBy: { startsOn: 'asc' as const },
    },
  }) satisfies Prisma.PlaceInclude

/**
 * Attach the computed open status (null when no structured hours), with the
 * owner's temporary override applied. The override fields themselves are
 * stripped: public clients only see their effect in `openStatus`.
 */
export function withOpenStatus<
  T extends {
    hours: HoursRow[]
    hoursExceptions: HoursExceptionRow[]
    statusOverride?: 'OPEN' | 'CLOSED' | null
    overrideUntil?: Date | null
  },
>(place: T) {
  const { statusOverride, overrideUntil, ...rest } = place
  const computed = openStatus(place.hours, place.hoursExceptions)
  return {
    ...rest,
    openStatus: applyOverride(
      computed,
      statusOverride,
      overrideUntil,
      place.hours,
      place.hoursExceptions,
    ),
  }
}

const toExceptionData = (e: HoursExceptionDto) => ({
  startsOn: new Date(e.startsOn),
  endsOn: new Date(e.endsOn),
  closed: e.closed,
  opensMin: e.closed ? null : (e.opensMin ?? null),
  closesMin: e.closed ? null : (e.closesMin ?? null),
  label: e.label ?? null,
})

const round1 = (n: number) => Math.round(n * 10) / 10

/** Drop legacy type-specific columns: they're written only from attributes. */
function stripLegacy<T extends Record<string, unknown>>(fields: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(fields).filter(([k]) => !LEGACY_COLUMNS.has(k)),
  ) as Partial<T>
}

export { haversineKm }
