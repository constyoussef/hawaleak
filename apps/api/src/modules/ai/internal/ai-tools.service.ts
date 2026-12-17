import { Injectable, NotFoundException } from '@nestjs/common'
import { AreaService } from '../../area/area.service'
import { CategoriesService } from '../../categories/categories.service'
import { BrowseQueryDto, NearbyQueryDto } from '../../places/dto/public-query.dto'
import { PlacesDiscoveryService } from '../../places/places-discovery.service'
import { PlacesService } from '../../places/places.service'
import { aiError } from '../ai-error'
import {
  toAiPlaceDetail,
  toAiPlaceView,
  type AiPlaceDetail,
  type AiPlaceView,
  type PublicPlaceDetailInput,
  type PublicPlaceInput,
} from './ai-place.projection'
import type { AiCaller } from './ai-tool.decorator'
import type {
  AreasResolveToolDto,
  CategoriesListToolDto,
  PlaceDetailsToolDto,
  PlacesNearbyToolDto,
  PlacesSearchToolDto,
} from './dto/tool.dto'

const notFound = () => aiError(404, 'TOOL_NOT_FOUND', 'Not found')

interface AreaInput {
  id: string
  slug: string
  slugAr: string
  nameAr: string
  nameEn: string
  governorateAr: string | null
  governorateEn: string | null
  cityAr: string | null
  cityEn: string | null
  lat: number
  lng: number
  radiusKm: number
  launchedAt: Date | string | null
}

const toAiArea = (a: AreaInput) => ({
  id: a.id,
  slug: a.slug,
  slugAr: a.slugAr,
  nameAr: a.nameAr,
  nameEn: a.nameEn,
  governorateAr: a.governorateAr,
  governorateEn: a.governorateEn,
  cityAr: a.cityAr,
  cityEn: a.cityEn,
  lat: a.lat,
  lng: a.lng,
  radiusKm: a.radiusKm,
  launchedAt: a.launchedAt == null ? null : a.launchedAt instanceof Date ? a.launchedAt.toISOString() : a.launchedAt,
})

/**
 * The AI tools (tool-contracts.md). Each one calls the same service the
 * public route calls, always as the public (`staff = false`, `legacyOnly =
 * false`: there is no code path where an AI call passes `true`), and projects
 * the result into the small AI types. Read-only; no query of its own.
 */
@Injectable()
export class AiToolsService {
  constructor(
    private readonly discovery: PlacesDiscoveryService,
    private readonly places: PlacesService,
    private readonly categories: CategoriesService,
    private readonly areas: AreaService,
  ) {}

  async placesSearch(dto: PlacesSearchToolDto, _caller: AiCaller) {
    const q = Object.assign(new BrowseQueryDto(), definedOnly(dto))
    let result
    try {
      result = await this.discovery.browse(q, {}, false, false)
    } catch (e) {
      // An unknown or non-LIVE area slug: one answer for both.
      if (e instanceof NotFoundException) throw notFound()
      throw e
    }
    return {
      items: result.items.map((p) => toAiPlaceView(p as unknown as PublicPlaceInput)),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
      hasMore: result.hasMore,
      usedLocation: result.usedLocation,
    }
  }

  async placesNearby(dto: PlacesNearbyToolDto, _caller: AiCaller) {
    const q = Object.assign(new NearbyQueryDto(), definedOnly(dto))
    const { items } = await this.discovery.findNearby(q, false, false)
    return { items: items.map((p) => toAiPlaceView(p as unknown as PublicPlaceInput)) }
  }

  async placeDetails(dto: PlaceDetailsToolDto, _caller: AiCaller) {
    const ids = [...new Set(dto.ids)]
    // `findOne(id, false)`: the public read, 404 for unknown and unpublished alike.
    const found = await Promise.all(
      ids.map(async (id) => {
        try {
          return await this.places.findOne(id, false)
        } catch (e) {
          if (e instanceof NotFoundException) return null
          throw e
        }
      }),
    )
    const items: AiPlaceDetail[] = []
    const notFoundIds: string[] = []
    found.forEach((place, i) => {
      if (place) items.push(toAiPlaceDetail(place as unknown as PublicPlaceDetailInput))
      else notFoundIds.push(ids[i])
    })
    if (items.length === 0) throw notFound()
    return { items, notFoundIds }
  }

  async categoriesList(_dto: CategoriesListToolDto, _caller: AiCaller) {
    const rows = await this.categories.listPublic()
    return {
      items: rows.map((c) => ({
        id: c.id,
        slug: c.slug,
        nameAr: c.nameAr,
        nameEn: c.nameEn,
        pluralAr: c.pluralAr,
        pluralEn: c.pluralEn,
        keywords: c.keywords,
        supportsDoctors: c.supportsDoctors,
      })),
    }
  }

  async areasResolve(dto: AreasResolveToolDto, _caller: AiCaller) {
    if (dto.lat !== undefined && dto.lng !== undefined) {
      const r = await this.areas.resolve(dto.lat, dto.lng)
      return {
        resolved: { area: r.area ? toAiArea(r.area) : null, inside: r.inside, distanceKm: r.distanceKm },
        areas: null,
      }
    }
    const list = await this.areas.list(false)
    return {
      resolved: null,
      areas: list.map((a) => ({ ...toAiArea(a), categories: a.categories })),
    }
  }
}

/** Drops undefined keys so the service DTO defaults stay in force. */
function definedOnly<T extends object>(dto: T): Partial<T> {
  return Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) as Partial<T>
}

export type { AiPlaceView }
