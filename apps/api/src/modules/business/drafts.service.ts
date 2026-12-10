import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import {
  AreaStatus,
  BranchStatus,
  BusinessRole,
  BusinessStatus,
  ClaimChannel,
  ClaimStatus,
  MembershipStatus,
  PlaceSource,
  Prisma,
  UserRole,
  VerificationStatus,
} from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { containingArea } from '../area/resolve'
import { claimDistances, readExifGps } from '../claims/claim-evidence'
import { CLAIMS_PER_USER_PER_DAY, assertTakenAtFresh } from '../claims/claimant-claims.service'
import { EvidenceService, isEvidenceKeyOf } from '../claims/evidence.service'
import { haversineKm } from '../places/geo'
import { nameSimilarity } from '../places/search'
import type { CreateDraftDto, DuplicatesQueryDto, SubmitDraftDto } from './dto/draft.dto'
import { type Actor, audit, joinBusiness, lockBusiness } from './memberships'

/** A place this close to the new one may be the same place. */
export const DUPLICATE_RADIUS_M = 150
/** Names at least this alike (pg_trgm-style, 0..1) count as the same name. */
export const DUPLICATE_NAME_THRESHOLD = 0.4
/** Drafts one user may have open (status DRAFT, active Owner) at once. */
export const OPEN_DRAFTS_PER_USER = 2
const MAX_MATCHES = 20
const MAX_CANDIDATES = 300
const M_PER_DEG = 111_320

export type DuplicateMatch = {
  id: string
  name: string
  nameAr: string | null
  lat: number
  lng: number
  distanceM: number
  businessStatus: BusinessStatus | null
  reason: 'name' | 'phone'
}

type Db = Pick<Prisma.TransactionClient, '$queryRaw'>

const business = (userId: string): Actor => ({ id: userId, domain: 'business' })

const ARABIC_DIGIT_ZERO = 0x0660
const EXT_ARABIC_DIGIT_ZERO = 0x06f0

/**
 * The national part of a phone, digits only (no 0, 20, 0020 or +20), for
 * matching however a place's phone was typed; null when too short to mean
 * anything. Landlines count too, so this is not `normalizePhone`, which
 * only takes mobiles.
 */
export function phoneKey(input: string | undefined | null): string | null {
  if (!input) return null
  let d = input
    .replace(/[٠-٩۰-۹]/g, (c) => {
      const code = c.charCodeAt(0)
      return String(code >= EXT_ARABIC_DIGIT_ZERO ? code - EXT_ARABIC_DIGIT_ZERO : code - ARABIC_DIGIT_ZERO)
    })
    .replace(/\D/g, '')
  if (d.startsWith('0020')) d = d.slice(4)
  else if (d.startsWith('20') && d.length >= 11) d = d.slice(2)
  else if (d.startsWith('0')) d = d.slice(1)
  return d.length >= 7 ? d : null
}

/**
 * Places that may be the one being added: within 150 m with a similar Arabic
 * or English name, or listing the same phone anywhere. Every place counts,
 * whatever its status (an archived or draft one is still a duplicate). Only
 * non-identifying fields come back: never the phone.
 */
export async function findDuplicates(
  db: Db,
  q: { lat: number; lng: number; name: string; nameAr?: string | null; phone?: string | null },
): Promise<DuplicateMatch[]> {
  const dLat = DUPLICATE_RADIUS_M / M_PER_DEG
  const dLng = DUPLICATE_RADIUS_M / (M_PER_DEG * Math.max(0.01, Math.cos((q.lat * Math.PI) / 180)))
  const key = phoneKey(q.phone)
  const digits = Prisma.sql`regexp_replace(p."phone", '[^0-9]', '', 'g')`
  const phoneMatch = key
    ? Prisma.sql`(p."phone" IS NOT NULL AND right(${digits}, ${key.length}) = ${key})`
    : Prisma.sql`FALSE`
  const rows = await db.$queryRaw<
    {
      id: string
      name: string
      nameAr: string | null
      lat: number
      lng: number
      businessStatus: BusinessStatus | null
      phoneMatch: boolean
    }[]
  >(Prisma.sql`
    SELECT p."id", p."name", p."nameAr", p."lat", p."lng", b."status" AS "businessStatus",
           ${phoneMatch} AS "phoneMatch"
    FROM "Place" p
    LEFT JOIN "Business" b ON b."id" = p."businessId"
    WHERE (p."lat" BETWEEN ${q.lat - dLat} AND ${q.lat + dLat}
           AND p."lng" BETWEEN ${q.lng - dLng} AND ${q.lng + dLng})
       OR ${phoneMatch}
    LIMIT ${MAX_CANDIDATES}`)

  const mine = [q.name, q.nameAr].filter((n): n is string => !!n)
  const out: DuplicateMatch[] = []
  for (const r of rows) {
    const distanceM = Math.round(haversineKm(q.lat, q.lng, r.lat, r.lng) * 1000)
    let reason: DuplicateMatch['reason'] | null = r.phoneMatch ? 'phone' : null
    if (!reason && distanceM <= DUPLICATE_RADIUS_M) {
      const theirs = [r.name, r.nameAr].filter((n): n is string => !!n)
      const best = Math.max(0, ...mine.flatMap((a) => theirs.map((b) => nameSimilarity(a, b))))
      if (best >= DUPLICATE_NAME_THRESHOLD) reason = 'name'
    }
    if (!reason) continue
    out.push({
      id: r.id,
      name: r.name,
      nameAr: r.nameAr,
      lat: r.lat,
      lng: r.lng,
      distanceM,
      businessStatus: r.businessStatus,
      reason,
    })
  }
  return out.sort((a, b) => a.distanceM - b.distanceM).slice(0, MAX_MATCHES)
}

/**
 * Owner-created drafts (P2.6): find duplicates, create a DRAFT business with
 * its DRAFT branch, submit it for review with photo evidence. Approval and
 * rejection belong to the platform (P2.7). Behind `ONLINE_CLAIMS`.
 */
@Injectable()
export class DraftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: EvidenceService,
  ) {}

  /** GET /businesses/duplicates */
  async duplicates(q: DuplicatesQueryDto) {
    return { items: await findDuplicates(this.prisma, q) }
  }

  /** POST /businesses */
  async create(userId: string, dto: CreateDraftDto) {
    if (!phoneKey(dto.phone)) throw new BadRequestException('Invalid phone number')
    const notDuplicateOf = [...new Set(dto.notDuplicateOf ?? [])]

    const created = await this.prisma.$transaction(async (tx) => {
      // One user's creates at a time, so the draft limit can't race.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`drafts:user:${userId}`}))`

      const open = await tx.businessMembership.count({
        where: {
          userId,
          role: BusinessRole.OWNER,
          status: MembershipStatus.ACTIVE,
          business: { status: BusinessStatus.DRAFT },
        },
      })
      if (open >= OPEN_DRAFTS_PER_USER)
        throw new ConflictException('You already have the maximum number of drafts under way')

      const category = await tx.category.findUnique({
        where: { id: dto.primaryCategoryId },
        select: { id: true, active: true, legacyType: true },
      })
      if (!category || !category.active) throw new BadRequestException('Unknown category')

      const areas = await tx.area.findMany({
        where: { status: { in: [AreaStatus.LIVE, AreaStatus.COLLECTING] } },
        select: { id: true, lat: true, lng: true, radiusKm: true },
      })
      const area = containingArea(areas, dto.lat, dto.lng)
      if (!area) throw new UnprocessableEntityException('Hawaleak does not cover this location yet')

      const matches = await findDuplicates(tx, dto)
      if (matches.some((m) => !notDuplicateOf.includes(m.id)))
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          error: 'Conflict',
          message: 'This place may already be on Hawaleak',
          matches,
        })

      const biz = await tx.business.create({
        data: {
          name: dto.name,
          nameAr: dto.nameAr || null,
          primaryCategoryId: category.id,
          status: BusinessStatus.DRAFT,
          verification: VerificationStatus.UNVERIFIED,
        },
        select: { id: true },
      })
      const place = await tx.place.create({
        data: {
          businessId: biz.id,
          name: dto.name,
          nameAr: dto.nameAr || null,
          categoryId: category.id,
          type: category.legacyType,
          areaId: area.id,
          lat: dto.lat,
          lng: dto.lng,
          phone: dto.phone,
          branchStatus: BranchStatus.DRAFT,
          source: PlaceSource.OWNER,
        },
        select: { id: true },
      })
      await joinBusiness(tx, {
        businessId: biz.id,
        userId,
        role: BusinessRole.OWNER,
        source: 'OWNER_DRAFT',
        placeIds: [],
        actor: business(userId),
        reason: `Created draft business ${biz.id}`,
        conflictMessage: 'You already manage this business',
      })

      // A plain user becomes a place owner, as a redeemed card makes one.
      // Sessions re-read the account's role on every request (JwtStrategy),
      // so the owner routes work at once, without signing in again.
      const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true } })
      if (user?.role === UserRole.USER) {
        await tx.user.update({ where: { id: userId }, data: { role: UserRole.PLACE_OWNER } })
        await audit(
          tx,
          business(userId),
          'user.role_changed',
          { type: 'User', id: userId },
          {
            before: { role: UserRole.USER },
            after: { role: UserRole.PLACE_OWNER },
            reason: `Created draft business ${biz.id}`,
          },
        )
      }

      await audit(
        tx,
        business(userId),
        'business.draft_created',
        { type: 'Business', id: biz.id },
        {
          after: {
            status: BusinessStatus.DRAFT,
            verification: VerificationStatus.UNVERIFIED,
            placeId: place.id,
            name: dto.name,
            nameAr: dto.nameAr || null,
            primaryCategoryId: category.id,
            areaId: area.id,
            lat: dto.lat,
            lng: dto.lng,
            notDuplicateOf,
          },
        },
      )
      return { businessId: biz.id, placeId: place.id }
    })
    return {
      data: {
        ...created,
        status: BusinessStatus.DRAFT,
        verification: VerificationStatus.UNVERIFIED,
        branchStatus: BranchStatus.DRAFT,
      },
    }
  }

  /** POST /businesses/:id/submit */
  async submit(userId: string, businessId: string, dto: SubmitDraftDto, now = new Date()) {
    if (!isEvidenceKeyOf(userId, dto.photoKey)) throw new BadRequestException('Invalid photo')
    assertTakenAtFresh(dto.photoTakenAt, now)
    // Cheap refusal before any storage traffic; re-checked under the lock.
    await this.requireOwner(this.prisma, businessId, userId)

    // Network I/O stays out of the transaction: it must not hold row locks.
    const head = await this.storage.readHead(dto.photoKey)
    if (!head) throw new BadRequestException('Upload the photo first')
    const exif = await readExifGps(head)

    const result = await this.prisma.$transaction(async (tx) => {
      // Shares the claimant's daily limit, so both flows count together.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`claims:user:${userId}`}))`
      await lockBusiness(tx, businessId)
      await this.requireOwner(tx, businessId, userId)

      const biz = await tx.business.findUnique({
        where: { id: businessId },
        select: { status: true, verification: true },
      })
      if (!biz) throw new NotFoundException('Business not found')
      if (
        biz.status !== BusinessStatus.DRAFT ||
        (biz.verification !== VerificationStatus.UNVERIFIED && biz.verification !== VerificationStatus.REJECTED)
      )
        throw new ConflictException('This business can not be submitted in its current state')

      const place = await tx.place.findFirst({
        where: { businessId, branchStatus: BranchStatus.DRAFT },
        orderBy: { createdAt: 'asc' },
        select: { id: true, lat: true, lng: true },
      })
      if (!place) throw new ConflictException('This business has no draft branch to submit')

      if (await tx.claimRequest.findFirst({ where: { photoKey: dto.photoKey }, select: { id: true } }))
        throw new ConflictException('This photo was already used')
      const today = await tx.claimRequest.count({
        where: {
          claimantId: userId,
          channel: ClaimChannel.ONLINE,
          createdAt: { gte: new Date(now.getTime() - 86_400_000) },
        },
      })
      if (today >= CLAIMS_PER_USER_PER_DAY)
        throw new HttpException('Too many submissions today, try again tomorrow', HttpStatus.TOO_MANY_REQUESTS)

      const { gpsM } = claimDistances({ photoLat: dto.photoLat, photoLng: dto.photoLng }, place)
      const claim = await tx.claimRequest.create({
        data: {
          businessId,
          placeId: place.id,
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
        select: { id: true },
      })
      // The state check makes a concurrent decision win cleanly.
      const moved = await tx.business.updateMany({
        where: {
          id: businessId,
          status: BusinessStatus.DRAFT,
          verification: { in: [VerificationStatus.UNVERIFIED, VerificationStatus.REJECTED] },
        },
        data: { verification: VerificationStatus.PENDING, version: { increment: 1 } },
      })
      if (moved.count !== 1)
        throw new ConflictException('This business can not be submitted in its current state')
      await audit(
        tx,
        business(userId),
        'business.draft_submitted',
        { type: 'Business', id: businessId },
        {
          before: { verification: biz.verification },
          after: {
            verification: VerificationStatus.PENDING,
            claimRequestId: claim.id,
            placeId: place.id,
            distanceM: gpsM,
          },
        },
      )
      return { claimRequestId: claim.id, placeId: place.id }
    })
    return {
      data: { businessId, ...result, status: BusinessStatus.DRAFT, verification: VerificationStatus.PENDING },
    }
  }

  /** The caller must be the business's active Owner; anyone else gets a 404. */
  private async requireOwner(
    db: Pick<Prisma.TransactionClient, 'businessMembership'>,
    businessId: string,
    userId: string,
  ) {
    const m = await db.businessMembership.findUnique({
      where: { businessId_userId: { businessId, userId } },
      select: { role: true, status: true },
    })
    if (!m || m.status !== MembershipStatus.ACTIVE || m.role !== BusinessRole.OWNER)
      throw new NotFoundException('Business not found')
  }
}
