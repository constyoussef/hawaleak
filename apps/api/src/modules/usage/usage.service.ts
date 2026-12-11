import { Injectable, Logger } from '@nestjs/common'
import { type Prisma, UsageKind } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { USAGE_PLACE_KINDS } from '@hawaleak/types'
import { PrismaService } from '../../prisma.service'
import { AreaService, PUBLIC_PLACE } from '../area/area.service'
import { cairoDay, dayToDate } from './cairo-day'
import { searchWords } from './search-text'

const KINDS = new Set<string>(Object.values(UsageKind))
const NEEDS_PLACE = new Set<string>(USAGE_PLACE_KINDS)
const MAX_ID_LENGTH = 40

const idOf = (v: unknown): string | undefined =>
  typeof v === 'string' && v.length > 0 && v.length <= MAX_ID_LENGTH ? v : undefined

/**
 * Writes usage (ADR-049). Analytics must never get in the app's way, so a
 * failed write is swallowed. The failure is logged with its class and
 * Prisma code only: an error message can quote the row (an install ID, a
 * search), and those must never reach a log or Sentry.
 */
@Injectable()
export class UsageService {
  private readonly log = new Logger(UsageService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly areas: AreaService,
  ) {}

  /**
   * Stores the valid events of a batch. A bad item (unknown kind, a kind
   * that needs a place without one, an unknown or unpublished place) is
   * dropped on its own. The area of a place event is the place's own; the
   * client's `areaId` counts only for APP_OPEN, and only for a LIVE area.
   */
  async recordEvents(installId: string, items: unknown[]): Promise<void> {
    try {
      const parsed = items.flatMap((item) => {
        if (typeof item !== 'object' || item === null) return []
        const { kind, placeId, areaId } = item as Record<string, unknown>
        if (typeof kind !== 'string' || !KINDS.has(kind)) return []
        const place = idOf(placeId)
        if (NEEDS_PLACE.has(kind) && !place) return []
        return [{ kind: kind as UsageKind, placeId: place, areaId: idOf(areaId) }]
      })
      if (!parsed.length) return

      const placeIds = [...new Set(parsed.flatMap((e) => (e.placeId && NEEDS_PLACE.has(e.kind) ? [e.placeId] : [])))]
      const places = placeIds.length
        ? await this.prisma.place.findMany({
            where: { id: { in: placeIds }, ...PUBLIC_PLACE },
            select: { id: true, areaId: true },
          })
        : []
      const areaOfPlace = new Map(places.map((p) => [p.id, p.areaId]))
      const liveAreas = parsed.some((e) => e.kind === UsageKind.APP_OPEN && e.areaId)
        ? new Set((await this.areas.live()).map((a) => a.id))
        : new Set<string>()

      const data = parsed.flatMap((e): Prisma.UsageEventCreateManyInput[] => {
        if (e.kind === UsageKind.APP_OPEN) {
          return [{ kind: e.kind, installId, placeId: null, areaId: e.areaId && liveAreas.has(e.areaId) ? e.areaId : null }]
        }
        const areaId = areaOfPlace.get(e.placeId!)
        return areaId ? [{ kind: e.kind, installId, placeId: e.placeId!, areaId }] : []
      })
      if (data.length) await this.prisma.usageEvent.createMany({ data })
    } catch (e) {
      this.failed('events', e)
    }
  }

  /**
   * Stores one search as normalized words, the result count, the area and
   * the Cairo day: no install ID, no time, a random uuid as the id. A query
   * that is empty after cleaning is not stored.
   */
  async recordSearch(
    input: { query: string; resultCount: number; areaId?: string },
    now = new Date(),
  ): Promise<void> {
    try {
      const words = searchWords(input.query)
      if (!words) return
      const areaId = idOf(input.areaId)
      const live = areaId ? (await this.areas.live()).some((a) => a.id === areaId) : false
      await this.prisma.usageSearch.create({
        data: {
          id: randomUUID(),
          words,
          resultCount: input.resultCount,
          areaId: live ? areaId : null,
          day: dayToDate(cairoDay(now)),
        },
        select: { id: true },
      })
    } catch (e) {
      this.failed('search', e)
    }
  }

  private failed(what: string, e: unknown) {
    const code = (e as { code?: unknown })?.code
    this.log.warn(`could not store usage ${what}: ${e instanceof Error ? e.constructor.name : typeof e}${typeof code === 'string' ? ` ${code}` : ''}`)
  }
}
