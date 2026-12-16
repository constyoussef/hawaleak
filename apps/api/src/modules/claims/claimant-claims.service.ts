import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { ClaimChannel, ClaimStatus } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { PUBLIC_PLACE } from '../area/area.service'
import { type Actor, audit, isMember, lockPlaceBusiness } from '../business/memberships'
import { claimDistances, readExifGps } from './claim-evidence'
import { OPEN_CLAIM_STATUSES, canMoveClaim } from './claim-transitions'
import type { AnswerClaimDto, SubmitClaimDto } from './claimant-claims.dto'
import { reopenDraftIfNoOpenClaim } from './reopen-draft'
import { EvidenceService, isEvidenceKeyOf } from './evidence.service'

/** Online claims one user may file in any 24 hours, across businesses. */
export const CLAIMS_PER_USER_PER_DAY = 3
/** Open claims one business may have at once (spam guard). */
export const OPEN_CLAIMS_PER_BUSINESS = 5
/** After a rejection, the same user waits this long to claim the same business. */
export const RECLAIM_AFTER_DAYS = 7
/** A photo "taken" later than this ahead of the server clock is refused. */
export const PHOTO_FUTURE_SLACK_MS = 5 * 60_000
/** A photo older than this is not evidence of being there now. */
export const PHOTO_MAX_AGE_MS = 24 * 60 * 60_000
const MY_CLAIMS_LIMIT = 50
const DAY_MS = 86_400_000

const claimant = (userId: string): Actor => ({ id: userId, domain: 'business' })

/** What a claimant may see of their own claim: never the photo, EXIF or distances. */
const SUMMARY_SELECT = {
  id: true,
  placeId: true,
  channel: true,
  status: true,
  infoRequest: true,
  reason: true,
  createdAt: true,
  decidedAt: true,
  place: { select: { name: true, nameAr: true } },
} as const

type SummaryRow = {
  id: string
  placeId: string
  channel: ClaimChannel
  status: ClaimStatus
  infoRequest: string | null
  reason: string | null
  createdAt: Date
  decidedAt: Date | null
  place: { name: string; nameAr: string | null }
}

const toSummary = (c: SummaryRow) => ({
  id: c.id,
  placeId: c.placeId,
  placeName: c.place.name,
  placeNameAr: c.place.nameAr,
  channel: c.channel,
  status: c.status,
  infoRequest: c.infoRequest,
  reason: c.reason,
  createdAt: c.createdAt,
  decidedAt: c.decidedAt,
})

type Photo = {
  photoKey: string
  photoLat: number
  photoLng: number
  photoAccuracyM: number
  photoTakenAt: Date
}

/**
 * Online claims, from the claimant's side (P2.5, ADR-043): submit with a
 * photo taken at the place, see their own claims, withdraw, and answer a
 * "more information" request. Behind `ONLINE_CLAIMS` (OnlineClaimsGuard).
 * The server stores the distances for the officer and never decides by them.
 */
@Injectable()
export class ClaimantClaimsService {
  private readonly log = new Logger('ClaimantClaims')

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: EvidenceService,
  ) {}

  /** POST /claims/evidence */
  async presign(userId: string, sizeBytes: number) {
    return { data: await this.storage.presignUpload(userId, sizeBytes) }
  }

  /** POST /claims */
  async submit(userId: string, dto: SubmitClaimDto, now = new Date()) {
    if (!isEvidenceKeyOf(userId, dto.photoKey)) throw new BadRequestException('Invalid photo')
    assertTakenAtFresh(dto.photoTakenAt, now)
    // Cheap refusal before any storage traffic; re-checked under the lock.
    if (!(await this.publicPlace(this.prisma, dto.placeId)))
      throw new NotFoundException('Place not found')

    // Network I/O stays out of the transaction: it must not hold row locks.
    const exif = await this.readExif(dto.photoKey)

    const claim = await this.prisma.$transaction(async (tx) => {
      // One claimant's checks at a time, so the daily limit can't race.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`claims:user:${userId}`}))`
      const place = await this.publicPlace(tx, dto.placeId)
      if (!place) throw new NotFoundException('Place not found')
      const businessId = await lockPlaceBusiness(tx, dto.placeId)
      if (!businessId) throw new NotFoundException('Place not found')

      if (await isMember(tx, businessId, userId))
        throw new ConflictException('You already manage this business')
      if (await tx.claimRequest.findFirst({ where: { photoKey: dto.photoKey }, select: { id: true } }))
        throw new ConflictException('This photo was already used')
      if (
        await tx.claimRequest.findFirst({
          where: { businessId, claimantId: userId, status: { in: OPEN_CLAIM_STATUSES } },
          select: { id: true },
        })
      )
        throw new ConflictException('You already have an open claim on this business')

      const rejected = await tx.claimRequest.findFirst({
        where: {
          businessId,
          claimantId: userId,
          status: ClaimStatus.REJECTED,
          decidedAt: { gt: new Date(now.getTime() - RECLAIM_AFTER_DAYS * DAY_MS) },
        },
        orderBy: { decidedAt: 'desc' },
        select: { decidedAt: true },
      })
      if (rejected?.decidedAt) {
        const retry = new Date(rejected.decidedAt.getTime() + RECLAIM_AFTER_DAYS * DAY_MS)
        throw new ConflictException(
          `Your last claim on this business was rejected. You can try again after ${retry.toISOString()}`,
        )
      }

      const today = await tx.claimRequest.count({
        where: {
          claimantId: userId,
          channel: ClaimChannel.ONLINE,
          createdAt: { gte: new Date(now.getTime() - DAY_MS) },
        },
      })
      if (today >= CLAIMS_PER_USER_PER_DAY)
        throw new HttpException(
          'Too many claims today, try again tomorrow',
          HttpStatus.TOO_MANY_REQUESTS,
        )
      const open = await tx.claimRequest.count({
        where: { businessId, status: { in: OPEN_CLAIM_STATUSES } },
      })
      if (open >= OPEN_CLAIMS_PER_BUSINESS)
        throw new ConflictException('This business has too many claims under review')

      const { gpsM } = claimDistances(
        { photoLat: dto.photoLat, photoLng: dto.photoLng },
        place,
      )
      const created = await tx.claimRequest.create({
        data: {
          businessId,
          placeId: dto.placeId,
          claimantId: userId,
          channel: ClaimChannel.ONLINE,
          status: ClaimStatus.PENDING,
          photoKey: dto.photoKey,
          photoLat: dto.photoLat,
          photoLng: dto.photoLng,
          photoAccuracyM: dto.photoAccuracyM,
          photoTakenAt: dto.photoTakenAt,
          exifLat: exif?.lat ?? null,
          exifLng: exif?.lng ?? null,
          distanceM: gpsM,
          note: dto.note || null,
        },
        select: SUMMARY_SELECT,
      })
      await audit(
        tx,
        claimant(userId),
        'claim.submitted',
        { type: 'ClaimRequest', id: created.id },
        { after: { status: ClaimStatus.PENDING, placeId: dto.placeId, businessId, distanceM: gpsM } },
      )
      return created
    })
    return { data: toSummary(claim) }
  }

  /** GET /claims/mine */
  async mine(userId: string) {
    const rows = await this.prisma.claimRequest.findMany({
      where: { claimantId: userId },
      orderBy: { createdAt: 'desc' },
      take: MY_CLAIMS_LIMIT,
      select: SUMMARY_SELECT,
    })
    return { data: rows.map(toSummary) }
  }

  /** POST /claims/:id/withdraw */
  async withdraw(userId: string, id: string, now = new Date()) {
    const claim = await this.prisma.claimRequest.findFirst({
      where: { id, claimantId: userId },
      select: { status: true, businessId: true },
    })
    if (!claim) throw new NotFoundException('Claim not found')
    if (!canMoveClaim(claim.status, ClaimStatus.WITHDRAWN))
      throw new ConflictException('This claim is already decided')

    const updated = await this.prisma.$transaction(async (tx) => {
      // The status check makes a concurrent decision win cleanly.
      const res = await tx.claimRequest.updateMany({
        where: { id, claimantId: userId, status: { in: OPEN_CLAIM_STATUSES } },
        data: { status: ClaimStatus.WITHDRAWN, reason: 'claimant', decidedAt: now },
      })
      if (res.count !== 1) throw new ConflictException('This claim is already decided')
      await reopenDraftIfNoOpenClaim(tx, claim.businessId)
      await audit(
        tx,
        claimant(userId),
        'claim.withdrawn',
        { type: 'ClaimRequest', id },
        {
          before: { status: claim.status },
          after: { status: ClaimStatus.WITHDRAWN },
          reason: 'claimant',
        },
      )
      return tx.claimRequest.findUniqueOrThrow({ where: { id }, select: SUMMARY_SELECT })
    })
    return { data: toSummary(updated) }
  }

  /** POST /claims/:id/answer */
  async answer(userId: string, id: string, dto: AnswerClaimDto, now = new Date()) {
    const photo = parsePhoto(dto)
    const claim = await this.prisma.claimRequest.findFirst({
      where: { id, claimantId: userId },
      select: {
        status: true,
        note: true,
        photoKey: true,
        place: { select: { lat: true, lng: true } },
      },
    })
    if (!claim) throw new NotFoundException('Claim not found')
    if (claim.status !== ClaimStatus.MORE_INFO_REQUIRED)
      throw new ConflictException('This claim is not waiting for more information')

    let photoData: Record<string, unknown> = {}
    if (photo) {
      if (!isEvidenceKeyOf(userId, photo.photoKey)) throw new BadRequestException('Invalid photo')
      assertTakenAtFresh(photo.photoTakenAt, now)
      const exif = await this.readExif(photo.photoKey)
      const { gpsM } = claimDistances(photo, claim.place)
      photoData = {
        ...photo,
        exifLat: exif?.lat ?? null,
        exifLng: exif?.lng ?? null,
        distanceM: gpsM,
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (photo) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`claims:user:${userId}`}))`
        if (
          await tx.claimRequest.findFirst({ where: { photoKey: photo.photoKey }, select: { id: true } })
        )
          throw new ConflictException('This photo was already used')
      }
      // Races with the info timeout job and the officer: only a claim still
      // waiting for this answer is moved.
      const res = await tx.claimRequest.updateMany({
        where: { id, claimantId: userId, status: ClaimStatus.MORE_INFO_REQUIRED },
        data: {
          status: ClaimStatus.UNDER_REVIEW,
          note: appendAnswer(claim.note, dto.note, now),
          ...photoData,
        },
      })
      if (res.count !== 1) throw new ConflictException('This claim is not waiting for more information')
      await audit(
        tx,
        claimant(userId),
        'claim.info_answered',
        { type: 'ClaimRequest', id },
        {
          before: { status: ClaimStatus.MORE_INFO_REQUIRED },
          after: { status: ClaimStatus.UNDER_REVIEW, photoReplaced: !!photo },
        },
      )
      return tx.claimRequest.findUniqueOrThrow({ where: { id }, select: SUMMARY_SELECT })
    })

    // After commit, and best effort: the retention job also sweeps leftovers.
    if (photo && claim.photoKey && claim.photoKey !== photo.photoKey) {
      try {
        await this.storage.delete(claim.photoKey)
      } catch (e) {
        this.log.warn(`could not delete replaced photo of claim ${id}: ${(e as Error).message}`)
      }
    }
    return { data: toSummary(updated) }
  }

  private publicPlace(db: Pick<PrismaService, 'place'>, placeId: string) {
    return db.place.findFirst({
      where: { id: placeId, ...PUBLIC_PLACE },
      select: { lat: true, lng: true },
    })
  }

  /** The EXIF position of an uploaded photo; 400 if it was never uploaded. */
  private async readExif(key: string) {
    const head = await this.storage.readHead(key)
    if (!head) throw new BadRequestException('Upload the photo first')
    return readExifGps(head)
  }
}

export function assertTakenAtFresh(takenAt: Date, now: Date) {
  const t = takenAt.getTime()
  if (t > now.getTime() + PHOTO_FUTURE_SLACK_MS)
    throw new BadRequestException('The photo time is in the future')
  if (t < now.getTime() - PHOTO_MAX_AGE_MS)
    throw new BadRequestException('The photo is too old, take a new one')
}

/** The five photo fields come together or not at all. */
function parsePhoto(dto: AnswerClaimDto): Photo | null {
  const { photoKey, photoLat, photoLng, photoAccuracyM, photoTakenAt } = dto
  const given = [photoKey, photoLat, photoLng, photoAccuracyM, photoTakenAt].filter(
    (v) => v !== undefined,
  ).length
  if (given === 0) return null
  if (given !== 5) throw new BadRequestException('A new photo needs its key, position, accuracy and time')
  return {
    photoKey: photoKey!,
    photoLat: photoLat!,
    photoLng: photoLng!,
    photoAccuracyM: photoAccuracyM!,
    photoTakenAt: photoTakenAt!,
  }
}

/** Keeps the claimant's earlier text and adds the answer after a marker. */
function appendAnswer(earlier: string | null, answer: string, now: Date): string {
  const block = `--- Answer, ${now.toISOString()} ---\n${answer}`
  return earlier ? `${earlier}\n\n${block}` : block
}
