import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import {
  EvidenceStatus,
  LocationTargetType,
  Prisma,
} from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { audit } from '../business/memberships'
import { EVIDENCE_URL_TTL_SECONDS, EvidenceService } from '../claims/evidence.service'
import { DEFAULT_QUEUE_LIMIT, type LocationQueueQueryDto } from './location.dto'
import { targetOfEvidence, type LocationTarget } from './location.service'

/** Place columns a location decision can change (the history tab filter). */
export const LOCATION_FIELDS = [
  'lat',
  'lng',
  'street',
  'streetAr',
  'buildingNumber',
  'landmark',
  'landmarkAr',
  'accessNotes',
  'accessNotesAr',
  'buildingId',
  'floorId',
  'unitId',
  'entranceId',
  'areaId',
  'locationSource',
  'locationAccuracyM',
  'locationStatus',
  'locationVerifiedAt',
  'locationVerifiedById',
]

const USER_BRIEF = { select: { id: true, email: true, role: true } }

/** Evidence as staff see it: never the private bucket key. */
const strip = <T extends { photoKey: string | null }>({ photoKey, ...rest }: T) => ({
  ...rest,
  hasPhoto: !!photoKey && !('photoDeletedAt' in rest && rest.photoDeletedAt),
})

/** Admin reads of the location queue, an evidence item and a place's history (BL2a). */
@Injectable()
export class LocationQueryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly evidenceStore: EvidenceService,
  ) {}

  /** Oldest first, so the longest-waiting item is on top. */
  async queue(q: LocationQueueQueryDto) {
    const take = q.limit ?? DEFAULT_QUEUE_LIMIT
    const where: Prisma.LocationEvidenceWhereInput = {
      status: q.status ?? EvidenceStatus.PENDING,
      ...(q.kind && { kind: q.kind }),
      ...(q.area && {
        OR: [
          { place: { areaId: q.area } },
          { building: { areaId: q.area } },
          { entrance: { building: { areaId: q.area } } },
        ],
      }),
    }
    const rows = await this.prisma.locationEvidence.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: take + 1,
      ...(q.cursor && { cursor: { id: q.cursor }, skip: 1 }),
      include: {
        place: { select: { id: true, name: true, areaId: true } },
        building: { select: { id: true, name: true, areaId: true } },
        entrance: { select: { id: true, buildingId: true } },
        submittedBy: USER_BRIEF,
      },
    })
    const page = rows.slice(0, take)
    return {
      items: page.map(strip),
      nextCursor: rows.length > take ? page[page.length - 1].id : null,
    }
  }

  /** One evidence row with the target as it is now and a signed photo URL. */
  async get(id: string, reviewerId: string) {
    const ev = await this.prisma.locationEvidence.findUnique({
      where: { id },
      include: {
        submittedBy: USER_BRIEF,
        reviewedBy: USER_BRIEF,
        correction: true,
      },
    })
    if (!ev) throw new NotFoundException(`Evidence ${id} not found`)
    const target = await this.currentTarget(targetOfEvidence(ev))
    let photoViewUrl: string | null = null
    if (ev.photoKey && !ev.photoDeletedAt) {
      try {
        photoViewUrl = await this.evidenceStore.signedViewUrl(ev.photoKey)
        await audit(
          this.prisma as never,
          { id: reviewerId, domain: 'platform' },
          'location_evidence.photo_viewed',
          { type: 'location_evidence', id },
          {},
        )
      } catch (e) {
        if (!(e instanceof ServiceUnavailableException)) throw e
      }
    }
    return {
      ...strip(ev),
      target,
      /** True when the pin changed since the evidence was sent: accept would be 409. */
      stale: target.locationVersion !== ev.baseVersion,
      photoViewUrl,
      photoViewExpiresIn: photoViewUrl ? EVIDENCE_URL_TTL_SECONDS : null,
    }
  }

  private async currentTarget(t: LocationTarget) {
    const select = {
      id: true,
      lat: true,
      lng: true,
      locationSource: true,
      locationAccuracyM: true,
      locationStatus: true,
      locationVerifiedAt: true,
      locationVersion: true,
    } as const
    const row =
      t.type === LocationTargetType.PLACE
        ? await this.prisma.place.findUnique({ where: { id: t.id }, select: { ...select, name: true, buildingId: true, entranceId: true } })
        : t.type === LocationTargetType.BUILDING
          ? await this.prisma.building.findUnique({ where: { id: t.id }, select: { ...select, name: true } })
          : await this.prisma.buildingEntrance.findUnique({ where: { id: t.id }, select: { ...select, buildingId: true } })
    if (!row) throw new NotFoundException(`${t.type} ${t.id} not found`)
    return { type: t.type, ...row }
  }

  /** A place's location history: evidence and the location PlaceChange rows, newest first. */
  async placeHistory(placeId: string) {
    const place = await this.prisma.place.findUnique({
      where: { id: placeId },
      select: { id: true },
    })
    if (!place) throw new NotFoundException(`Place ${placeId} not found`)
    const [evidence, changes] = await Promise.all([
      this.prisma.locationEvidence.findMany({
        where: { placeId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { submittedBy: USER_BRIEF, reviewedBy: USER_BRIEF },
      }),
      this.prisma.placeChange.findMany({
        where: { placeId, field: { in: LOCATION_FIELDS } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: {
          actor: USER_BRIEF,
          approvedBy: USER_BRIEF,
        },
      }),
    ])
    return { evidence: evidence.map(strip), changes }
  }
}
