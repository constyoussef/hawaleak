import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  AreaStatus,
  BranchStatus,
  BusinessStatus,
  Prisma,
  UserRole,
  type Area,
  type PlaceType,
} from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import type { CreateAreaDto, UpdateAreaDto } from './dto/area.dto'
import { containingArea, resolveArea } from './resolve'

/** What every public area response carries. */
export type PublicArea = Pick<
  Area,
  | 'id'
  | 'slug'
  | 'slugAr'
  | 'nameAr'
  | 'nameEn'
  | 'governorateAr'
  | 'governorateEn'
  | 'cityAr'
  | 'cityEn'
  | 'lat'
  | 'lng'
  | 'radiusKm'
  | 'launchedAt'
>

const toPublic = ({
  id,
  slug,
  slugAr,
  nameAr,
  nameEn,
  governorateAr,
  governorateEn,
  cityAr,
  cityEn,
  lat,
  lng,
  radiusKm,
  launchedAt,
}: Area): PublicArea => ({
  id,
  slug,
  slugAr,
  nameAr,
  nameEn,
  governorateAr,
  governorateEn,
  cityAr,
  cityEn,
  lat,
  lng,
  radiusKm,
  launchedAt,
})

/** Prisma filter: places the public may see (their area is LIVE). */
export const LIVE_AREA = {
  area: { status: AreaStatus.LIVE },
} satisfies Prisma.PlaceWhereInput

/** Business and branch half of public visibility (P2.1). Until P1.7 makes
 *  businessId required, a place with no business counts as published. */
export const PUBLISHED_PLACE = {
  branchStatus: { in: [BranchStatus.ACTIVE, BranchStatus.TEMPORARILY_CLOSED] },
  OR: [
    { businessId: null },
    { business: { is: { status: BusinessStatus.ACTIVE, hiddenAt: null } } },
  ],
} satisfies Prisma.PlaceWhereInput

/** Places the public may see: LIVE area and published (P2.1). Has an `OR`
 *  key: never spread it next to another `OR`; put that one inside `AND`. */
export const PUBLIC_PLACE = {
  ...LIVE_AREA,
  ...PUBLISHED_PLACE,
} satisfies Prisma.PlaceWhereInput

/** PUBLISHED_PLACE for raw SQL on "Place" (findNearby). */
export const PUBLISHED_PLACE_SQL = Prisma.sql`AND "branchStatus" IN ('ACTIVE', 'TEMPORARILY_CLOSED') AND ("businessId" IS NULL OR "businessId" IN (SELECT id FROM "Business" WHERE status = 'ACTIVE' AND "hiddenAt" IS NULL))`

/**
 * Managed areas (M1.3, ADR-015/016/032). A short in-memory cache (writes
 * clear it) because every public list needs the LIVE set and the default.
 */
@Injectable()
export class AreaService {
  private static readonly CACHE_MS = 60_000
  private readonly logger = new Logger(AreaService.name)
  private cache: { at: number; rows: Area[] } | null = null

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  /** Every area, in admin order. */
  async all(): Promise<Area[]> {
    if (this.cache && Date.now() - this.cache.at < AreaService.CACHE_MS)
      return this.cache.rows
    const rows = await this.prisma.area.findMany({
      orderBy: [{ sort: 'asc' }, { slug: 'asc' }],
    })
    this.cache = { at: Date.now(), rows }
    return rows
  }

  private invalidate() {
    this.cache = null
  }

  async live(): Promise<Area[]> {
    return (await this.all()).filter((a) => a.status === AreaStatus.LIVE)
  }

  /**
   * The area apps that don't send `?area=` mean: PILOT_AREA_ID (legacy env,
   * default `faqous`) when it exists, else the first LIVE area.
   */
  async defaultArea(): Promise<Area | null> {
    const slug = this.config.get<string>('PILOT_AREA_ID')?.trim() || 'faqous'
    const all = await this.all()
    return (
      all.find((a) => a.slug === slug) ??
      all.find((a) => a.status === AreaStatus.LIVE) ??
      null
    )
  }

  /**
   * The area a list is for: `?area=<slug>` or the default. Non-LIVE areas
   * only for staff; an unknown or hidden slug is a 404 so it can't be probed.
   */
  async forQuery(
    slug: string | undefined,
    staff: boolean,
  ): Promise<Area | null> {
    if (!slug) return this.defaultArea()
    const area = (await this.all()).find((a) => a.slug === slug)
    if (!area || (!staff && area.status !== AreaStatus.LIVE))
      throw new NotFoundException('Unknown area')
    return area
  }

  /**
   * The area of one place, for lists scoped to it (`?placeId=` without
   * `?area=`): its clinic's doctors must not depend on the default area.
   * Null when the place is unknown or its area is hidden from the caller.
   */
  async ofPlace(placeId: string, staff: boolean): Promise<Area | null> {
    const place = await this.prisma.place.findUnique({
      where: { id: placeId },
      select: { areaId: true },
    })
    const area = place && (await this.all()).find((a) => a.id === place.areaId)
    return area && (staff || area.status === AreaStatus.LIVE) ? area : null
  }

  /**
   * The area a new place goes in. The point's containing area (nearest
   * centre on overlap). Outside every area only an ADMIN may save, and only
   * with an explicit area. An explicit area is otherwise taken as given.
   */
  async areaForPlace(
    point: { lat: number; lng: number },
    explicitId: string | undefined,
    role?: UserRole,
  ): Promise<string> {
    const all = await this.all()
    if (explicitId && !all.some((a) => a.id === explicitId))
      throw new BadRequestException('Unknown area')
    const inside = containingArea(all, point.lat, point.lng)
    if (explicitId && (inside || role === UserRole.ADMIN)) return explicitId
    if (inside) return inside.id
    throw new BadRequestException('Outside every area')
  }

  /** The containing area for a moved point, or null (callers keep the old one). */
  async containing(point: {
    lat: number
    lng: number
  }): Promise<string | null> {
    return containingArea(await this.all(), point.lat, point.lng)?.id ?? null
  }

  /** GET /areas/resolve (public): over LIVE areas only. */
  async resolve(lat: number, lng: number) {
    const { area, inside, distanceKm } = resolveArea(
      await this.live(),
      lat,
      lng,
    )
    return { area: area ? toPublic(area) : null, inside, distanceKm }
  }

  /** Place counts per area and category slug (and legacy type, for /area). */
  private async counts(areaIds: string[], published: boolean) {
    const [rows, categories] = await Promise.all([
      this.prisma.place.groupBy({
        by: ['areaId', 'categoryId', 'type'],
        where: { areaId: { in: areaIds }, ...(published && PUBLISHED_PLACE) },
        _count: { _all: true },
      }),
      this.prisma.category.findMany({ select: { id: true, slug: true } }),
    ])
    const slugOf = new Map(categories.map((c) => [c.id, c.slug]))
    const byArea = new Map<
      string,
      { categories: Map<string, number>; types: Map<PlaceType, number> }
    >()
    for (const r of rows) {
      const entry = byArea.get(r.areaId) ?? {
        categories: new Map(),
        types: new Map(),
      }
      const slug = slugOf.get(r.categoryId) ?? r.categoryId
      entry.categories.set(
        slug,
        (entry.categories.get(slug) ?? 0) + r._count._all,
      )
      if (r.type)
        entry.types.set(r.type, (entry.types.get(r.type) ?? 0) + r._count._all)
      byArea.set(r.areaId, entry)
    }
    const sorted = <K extends string>(m: Map<K, number> | undefined) =>
      [...(m ?? new Map<K, number>())].sort(([a], [b]) => a.localeCompare(b))
    return (areaId: string) => {
      const entry = byArea.get(areaId)
      return {
        categories: sorted(entry?.categories).map(([slug, count]) => ({
          slug,
          count,
        })),
        types: sorted(entry?.types).map(([type, count]) => ({ type, count })),
      }
    }
  }

  /** GET /areas: LIVE areas for the public; every area, with status, for staff. */
  async list(staff: boolean) {
    const areas = staff ? await this.all() : await this.live()
    const countsFor = await this.counts(areas.map((a) => a.id), !staff)
    return areas.map((a) => ({
      ...toPublic(a),
      ...(staff && { status: a.status, sort: a.sort }),
      categories: countsFor(a.id).categories,
    }))
  }

  /**
   * GET /area (legacy, installed apps): the default area in the old shape
   * (`id` is its slug), with counts per legacy type and per category.
   */
  async legacyArea() {
    const area = await this.defaultArea()
    if (!area) throw new NotFoundException('No area')
    const { categories, types } = (await this.counts([area.id], true))(area.id)
    return {
      id: area.slug,
      name: area.nameEn,
      nameAr: area.nameAr,
      lat: area.lat,
      lng: area.lng,
      radiusKm: area.radiusKm,
      types,
      categories,
    }
  }

  async create(dto: CreateAreaDto) {
    await this.assertUnique(dto.slug, dto.slugAr)
    const status = dto.status ?? AreaStatus.COLLECTING
    const created = await this.prisma.area.create({
      data: {
        ...dto,
        status,
        launchedAt: status === AreaStatus.LIVE ? new Date() : null,
      },
    })
    this.logger.log(`Area ${created.slug} created as ${status}`)
    this.invalidate()
    return created
  }

  async update(id: string, dto: UpdateAreaDto) {
    const current = await this.prisma.area.findUnique({ where: { id } })
    if (!current) throw new NotFoundException('Unknown area')
    if (dto.slugAr && dto.slugAr !== current.slugAr)
      await this.assertUnique(undefined, dto.slugAr)
    const goingLive =
      dto.status === AreaStatus.LIVE && current.status !== AreaStatus.LIVE
    const updated = await this.prisma.area.update({
      where: { id },
      data: {
        ...dto,
        ...(goingLive && !current.launchedAt && { launchedAt: new Date() }),
      },
    })
    // Until the change log (M1.4) exists, status changes go to the API log.
    if (dto.status && dto.status !== current.status) {
      this.logger.log(
        `Area ${current.slug} status ${current.status} -> ${dto.status}`,
      )
    }
    this.invalidate()
    return updated
  }

  private async assertUnique(
    slug: string | undefined,
    slugAr: string | undefined,
  ) {
    const clash = await this.prisma.area.findFirst({
      where: {
        OR: [...(slug ? [{ slug }] : []), ...(slugAr ? [{ slugAr }] : [])],
      },
      select: { id: true },
    })
    if (clash)
      throw new ConflictException('An area with this slug already exists')
  }

  /**
   * GET /areas/:id/coverage (ADMIN): per category, how many places and how
   * many are verified, have structured hours, have a phone.
   */
  async coverage(id: string) {
    const area = await this.prisma.area.findUnique({ where: { id } })
    if (!area) throw new NotFoundException('Unknown area')
    const places = await this.prisma.place.findMany({
      where: { areaId: id },
      select: {
        verifiedAt: true,
        phone: true,
        category: {
          select: { slug: true, nameAr: true, nameEn: true, sort: true },
        },
        _count: { select: { hours: true } },
      },
    })
    const rows = new Map<
      string,
      {
        slug: string
        nameAr: string
        nameEn: string
        sort: number
        places: number
        verified: number
        withHours: number
        withPhone: number
      }
    >()
    for (const p of places) {
      const row = rows.get(p.category.slug) ?? {
        ...p.category,
        places: 0,
        verified: 0,
        withHours: 0,
        withPhone: 0,
      }
      row.places += 1
      if (p.verifiedAt) row.verified += 1
      if (p._count.hours > 0) row.withHours += 1
      if (p.phone?.trim()) row.withPhone += 1
      rows.set(p.category.slug, row)
    }
    const categories = [...rows.values()]
      .sort((a, b) => a.sort - b.sort)
      .map(({ sort: _s, ...r }) => r)
    const total = categories.reduce(
      (t, r) => ({
        places: t.places + r.places,
        verified: t.verified + r.verified,
        withHours: t.withHours + r.withHours,
        withPhone: t.withPhone + r.withPhone,
      }),
      { places: 0, verified: 0, withHours: 0, withPhone: 0 },
    )
    return {
      area: { ...toPublic(area), status: area.status },
      total,
      categories,
    }
  }
}
