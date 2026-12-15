import { BadRequestException, Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import {
  AreaService,
  PUBLIC_PLACE,
  PUBLISHED_PLACE,
  PUBLISHED_PLACE_SQL,
} from '../area/area.service'
import { CategoriesService } from '../categories/categories.service'
import { asAttributes } from '../categories/attributes'
import {
  BrowseQueryDto,
  InBoundsQueryDto,
  parseBbox,
  NearbyQueryDto,
  ReelsQueryDto,
  TrendingQueryDto,
} from './dto/public-query.dto'
import { haversineKm } from './geo'
import { browsePlaces, isAlwaysOpen } from './browse'
import {
  attributeWords,
  categoryWords,
  matchPlace,
  type SearchMatch,
} from './search'
import {
  LEGACY_ONLY,
  PUBLIC_OMIT,
  hoursInclude,
  round1,
  withOpenStatus,
} from './place-response'
import {
  PlaceCategoryService,
  type AttributeFilters,
} from './place-category.service'

/**
 * Public discovery: nearby, browse/search, trending and reels. Public
 * callers only see places in LIVE areas (M1.3).
 */
@Injectable()
export class PlacesDiscoveryService {
  /** How far outside the area a user's point may be and still count for distances. */
  private static readonly AREA_MARGIN_KM = 5
  private static readonly BROWSE_CANDIDATE_CAP = 1000

  constructor(
    private readonly prisma: PrismaService,
    private readonly area: AreaService,
    private readonly categories: CategoriesService,
    private readonly placeCategory: PlaceCategoryService,
  ) {}

  /** The category / legacy / visibility filters shared by the spatial queries. */
  private placeFilters(
    categoryId: string | null | undefined,
    legacyOnly: boolean,
    staff: boolean,
  ) {
    return Prisma.sql`
      ${categoryId ? Prisma.sql`AND "categoryId" = ${categoryId}` : Prisma.empty}
      ${legacyOnly ? Prisma.sql`AND type IS NOT NULL` : Prisma.empty}
      ${staff ? Prisma.empty : Prisma.sql`AND "areaId" IN (SELECT id FROM "Area" WHERE status = 'LIVE') ${PUBLISHED_PLACE_SQL}`}`
  }

  /** Places within `radiusKm` of a point, nearest first, with `distanceKm`. */
  async findNearby(q: NearbyQueryDto, legacyOnly = false, staff = false) {
    const categoryId = await this.placeCategory.filter(q)
    if (categoryId === null) return { items: [] }
    // Sphere maths (use_spheroid = false) so these distances match the
    // haversine used in code (browse, reels): a place never shows 1.2 km in
    // one list and 1.3 km in another. ST_DWithin and `<->` use Place_geo_idx.
    const point = Prisma.sql`ST_SetSRID(ST_MakePoint(${q.lng}, ${q.lat}), 4326)::geography`
    const rows = await this.prisma.$queryRaw<
      { id: string; distanceKm: number }[]
    >(Prisma.sql`
      SELECT id, ST_Distance(geo, ${point}, false) / 1000 AS "distanceKm"
      FROM "Place"
      WHERE ST_DWithin(geo, ${point}, ${q.radiusKm * 1000}, false)
      ${this.placeFilters(categoryId, legacyOnly, staff)}
      ORDER BY geo <-> ${point}, id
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

  /**
   * Places inside a map rectangle (`bbox`, parsed by InBoundsQueryDto), the
   * ones nearest the centre first. `truncated` means more matched than
   * `limit`, so the app can ask the user to zoom in. Same visibility rules
   * as nearby.
   */
  async findInBounds(q: InBoundsQueryDto, legacyOnly = false, staff = false) {
    const categoryId = await this.placeCategory.filter(q)
    if (categoryId === null) return { items: [], truncated: false }
    const [minLng, minLat, maxLng, maxLat] = parseBbox(q.bbox)
    const centre = Prisma.sql`ST_SetSRID(ST_MakePoint(${(minLng + maxLng) / 2}, ${(minLat + maxLat) / 2}), 4326)::geography`
    const rows = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT id
      FROM "Place"
      WHERE geo && ST_MakeEnvelope(${minLng}, ${minLat}, ${maxLng}, ${maxLat}, 4326)::geography
      ${this.placeFilters(categoryId, legacyOnly, staff)}
      ORDER BY geo <-> ${centre}, id
      LIMIT ${q.limit + 1}
    `)
    if (rows.length === 0) return { items: [], truncated: false }
    const truncated = rows.length > q.limit
    const ids = rows.slice(0, q.limit).map((r) => r.id)
    const places = await this.prisma.place.findMany({
      where: { id: { in: ids } },
      omit: PUBLIC_OMIT,
      include: hoursInclude(),
    })
    const byId = new Map(places.map((p) => [p.id, p]))
    const items = ids.flatMap((id) => {
      const place = byId.get(id)
      return place ? [withOpenStatus(place)] : []
    })
    return { items, truncated }
  }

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
    const categoryId = await this.placeCategory.filter(q)
    const empty = {
      items: [],
      total: 0,
      page: q.page,
      pageSize: q.pageSize,
      hasMore: false,
      usedLocation: false,
    }
    if (categoryId === null) return empty
    const attributeWhere = await this.placeCategory.attributeWhere(
      categoryId,
      attrFilters,
    )
    const allCategories = new Map(
      (await this.categories.all()).map((c) => [c.id, c]),
    )
    // `?area=` or the legacy default (M1.3); places belong to it by `areaId`.
    const area = await this.area.forQuery(q.area, staff)
    if (!area) return empty
    const text = q.q?.trim()
    const where: Prisma.PlaceWhereInput = {
      areaId: area.id,
      ...(!staff && PUBLISHED_PLACE),
      ...(legacyOnly && LEGACY_ONLY),
      ...(categoryId && { categoryId }),
      ...(q.delivery && { hasDelivery: true }),
      ...(attributeWhere.length > 0 && { AND: attributeWhere }),
    }
    // Browse sorts in memory because open status is computed in code (not SQL),
    // which is fine at pilot scale (hundreds of places).
    const rows = await this.prisma.place.findMany({
      where,
      take: PlacesDiscoveryService.BROWSE_CANDIDATE_CAP,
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
        area.radiusKm + PlacesDiscoveryService.AREA_MARGIN_KM
    return browsePlaces(candidates, {
      openNow: q.openNow,
      user: usedLocation ? { lat: q.lat!, lng: q.lng! } : null,
      page: q.page,
      pageSize: q.pageSize,
      distanceKm: haversineKm,
    })
  }

  /** Most saved/liked places, best rated first among equals. */
  async findTrending(q: TrendingQueryDto, legacyOnly = false) {
    const categoryId = await this.placeCategory.filter(q)
    if (categoryId === null) return { items: [] }
    const items = await this.prisma.place.findMany({
      where: {
        ...PUBLIC_PLACE,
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
    const categoryId = await this.placeCategory.filter(q)
    if (categoryId === null)
      return { items: [], page: q.page, pageSize: q.pageSize, hasMore: false }
    const where: Prisma.PlaceWhereInput = {
      videoUrl: { not: null },
      ...PUBLIC_PLACE,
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
}
