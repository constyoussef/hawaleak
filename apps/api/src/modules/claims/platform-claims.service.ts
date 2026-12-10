import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import type {
  ClaimReviewCounts,
  ClaimReviewDetailResponse,
  ClaimReviewList,
  ClaimReviewRow,
} from '@hawaleak/types'
import {
  BranchStatus,
  BusinessRole,
  BusinessStatus,
  ClaimStatus,
  MembershipStatus,
  PhoneCheck,
  Prisma,
  VerificationStatus,
} from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { changeBranchStatus, markVerified, transitionBusiness } from '../business/lifecycle'
import {
  type Actor,
  audit,
  joinBusiness,
  lockBusiness,
  upgradeToPlaceOwner,
} from '../business/memberships'
import { claimDistances, claimWarnings } from './claim-evidence'
import { OPEN_CLAIM_STATUSES, canMoveClaim } from './claim-transitions'
import { EVIDENCE_URL_TTL_SECONDS, EvidenceService } from './evidence.service'
import {
  type ApproveClaimDto,
  DEFAULT_REVIEW_LIMIT,
  type MoreInfoDto,
  type PhoneCheckDto,
  type RejectClaimDto,
  type ReviewListQueryDto,
} from './platform-claims.dto'
import { maskPhone } from './phone-mask'
import { conflict } from '../transfers/transfer-errors'
import { TRANSFER_OPEN_MESSAGE, openTransfer } from '../transfers/transfer-ops'
import { OPEN_TRANSFER_STATUSES } from '../transfers/transfer-transitions'

type Tx = Prisma.TransactionClient

const officer = (id: string): Actor => ({ id, domain: 'platform' })

/** Written on the other open claims when one is approved (plan: they go to review, not rejected). */
export const OTHER_APPROVED_NOTE = 'Another claim on this business was approved; it now has an Owner'
const HISTORY_LIMIT = 50
/** The reason on the disputed transfer an approval on an owned business opens (P2.9). */
export const CLAIM_ON_OWNED_REASON = 'Claim on an owned business'

/** The statuses a claim may leave for `to`, from the one transition table. */
const statusesThatMoveTo = (to: ClaimStatus): ClaimStatus[] =>
  Object.values(ClaimStatus).filter((s) => canMoveClaim(s, to))

const ROW_SELECT = {
  id: true,
  status: true,
  channel: true,
  createdAt: true,
  phoneCheck: true,
  distanceM: true,
  photoLat: true,
  photoLng: true,
  exifLat: true,
  exifLng: true,
  business: { select: { id: true, name: true, nameAr: true, status: true, verification: true } },
  place: { select: { id: true, name: true, nameAr: true, lat: true, lng: true } },
  claimant: { select: { id: true, phone: true } },
} satisfies Prisma.ClaimRequestSelect

type RowData = Prisma.ClaimRequestGetPayload<{ select: typeof ROW_SELECT }>

const kindOf = (status: BusinessStatus) => (status === BusinessStatus.DRAFT ? 'draft' : 'claim')

/** Distances and warnings from what was stored; none for a card claim (no photo). */
function evidenceOf(c: RowData) {
  const d = claimDistances(c, c.place)
  const hasPosition = c.photoLat !== null && c.photoLng !== null
  return { d, warnings: hasPosition ? claimWarnings(d) : [] }
}

function toRow(c: RowData): ClaimReviewRow {
  return {
    id: c.id,
    kind: kindOf(c.business.status),
    status: c.status,
    channel: c.channel,
    createdAt: c.createdAt.toISOString(),
    phoneCheck: c.phoneCheck,
    business: c.business,
    place: { id: c.place.id, name: c.place.name, nameAr: c.place.nameAr },
    claimant: { id: c.claimant.id, phoneMasked: maskPhone(c.claimant.phone) },
    distanceM: c.distanceM,
    warnings: evidenceOf(c).warnings,
  }
}

/** The officer's words go after the claimant's, never over them. */
function appendNote(earlier: string | null, label: string, text: string, now: Date): string {
  const block = `--- ${label}, ${now.toISOString()} ---\n${text}`
  return earlier ? `${earlier}\n\n${block}` : block
}


/**
 * Officer review of claims and owner drafts (P2.4 evidence, P2.7 queue).
 * Every decision is a guarded status update inside the business lock, so
 * two officers (or a claimant withdrawing) can never both win. A "draft" is
 * a claim whose business is still DRAFT; everything else is a "claim".
 */
@Injectable()
export class PlatformClaimsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: EvidenceService,
  ) {}

  /** GET /platform/claims/:id/evidence */
  async evidence(claimId: string, officerId: string) {
    const claim = await this.prisma.claimRequest.findUnique({
      where: { id: claimId },
      select: { id: true, photoKey: true, evidenceDeletedAt: true },
    })
    if (!claim || !claim.photoKey || claim.evidenceDeletedAt)
      throw new NotFoundException('No evidence for this claim')
    const url = await this.storage.signedViewUrl(claim.photoKey)
    // Audited once the URL exists: a failed signing leaves no "viewed" row.
    await this.prisma.$transaction((tx) =>
      audit(tx, officer(officerId), 'evidence.viewed', { type: 'ClaimRequest', id: claim.id }, {}),
    )
    return { data: { url, expiresIn: EVIDENCE_URL_TTL_SECONDS } }
  }

  /** GET /platform/claims */
  async list(q: ReviewListQueryDto): Promise<ClaimReviewList> {
    const limit = q.limit ?? DEFAULT_REVIEW_LIMIT
    const where: Prisma.ClaimRequestWhereInput = {
      status: q.status ?? { in: OPEN_CLAIM_STATUSES },
    }
    if (q.kind === 'draft') where.business = { status: BusinessStatus.DRAFT }
    if (q.kind === 'claim') where.business = { status: { not: BusinessStatus.DRAFT } }
    const rows = await this.prisma.claimRequest.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      select: ROW_SELECT,
    })
    const page = rows.slice(0, limit)
    return {
      data: page.map(toRow),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    }
  }

  /** GET /platform/claims/counts: open items, for the nav badge. */
  async counts(): Promise<ClaimReviewCounts> {
    const open = { status: { in: OPEN_CLAIM_STATUSES } }
    const [claims, drafts] = await Promise.all([
      this.prisma.claimRequest.count({
        where: { ...open, business: { status: { not: BusinessStatus.DRAFT } } },
      }),
      this.prisma.claimRequest.count({
        where: { ...open, business: { status: BusinessStatus.DRAFT } },
      }),
    ])
    return { data: { claims, drafts } }
  }

  /** GET /platform/claims/:id */
  async get(id: string): Promise<ClaimReviewDetailResponse> {
    const c = await this.prisma.claimRequest.findUnique({
      where: { id },
      select: {
        ...ROW_SELECT,
        updatedAt: true,
        businessId: true,
        photoKey: true,
        photoAccuracyM: true,
        photoTakenAt: true,
        evidenceDeletedAt: true,
        note: true,
        infoRequest: true,
        reason: true,
        decidedAt: true,
        decidedBy: { select: { id: true, email: true } },
        business: {
          select: {
            id: true,
            name: true,
            nameAr: true,
            status: true,
            verification: true,
            version: true,
          },
        },
        place: {
          select: {
            id: true,
            name: true,
            nameAr: true,
            lat: true,
            lng: true,
            phone: true,
            area: { select: { id: true, nameEn: true, nameAr: true, status: true } },
          },
        },
      },
    })
    if (!c) throw new NotFoundException('Claim not found')
    const isDraft = c.business.status === BusinessStatus.DRAFT

    const [others, events, created, transfer] = await Promise.all([
      this.prisma.claimRequest.findMany({
        where: { businessId: c.businessId, id: { not: id }, status: { in: OPEN_CLAIM_STATUSES } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          status: true,
          createdAt: true,
          claimant: { select: { id: true, phone: true } },
        },
      }),
      this.prisma.auditEvent.findMany({
        where: { entityType: 'Business', entityId: c.businessId },
        orderBy: [{ at: 'desc' }, { id: 'desc' }],
        take: HISTORY_LIMIT,
      }),
      isDraft
        ? this.prisma.auditEvent.findFirst({
            where: {
              entityType: 'Business',
              entityId: c.businessId,
              action: 'business.draft_created',
            },
            orderBy: [{ at: 'asc' }, { id: 'asc' }],
            select: { after: true },
          })
        : Promise.resolve(null),
      // The disputed transfer an approval on an owned business opened (P2.9).
      this.prisma.ownershipTransfer.findFirst({
        where: { claimId: id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true },
      }),
    ])

    const dismissedIds = dismissedIdsOf(created?.after)
    const dismissed = dismissedIds.length
      ? await this.prisma.place.findMany({
          where: { id: { in: dismissedIds } },
          select: { id: true, name: true, nameAr: true, lat: true, lng: true },
        })
      : []

    const { d, warnings } = evidenceOf(c)
    const hasPosition = c.photoLat !== null && c.photoLng !== null
    const exifPoint =
      c.exifLat !== null && c.exifLng !== null ? { lat: c.exifLat, lng: c.exifLng } : null
    return {
      data: {
        ...toRow(c),
        updatedAt: c.updatedAt.toISOString(),
        business: c.business,
        place: {
          id: c.place.id,
          name: c.place.name,
          nameAr: c.place.nameAr,
          lat: c.place.lat,
          lng: c.place.lng,
          phone: c.place.phone,
          area: {
            id: c.place.area.id,
            name: c.place.area.nameEn,
            nameAr: c.place.area.nameAr,
            status: c.place.area.status,
          },
        },
        // Never the photo key: the signed URL has its own audited route.
        evidence: {
          hasPhoto: !!c.photoKey && !c.evidenceDeletedAt,
          deleted: !!c.evidenceDeletedAt,
          takenAt: c.photoTakenAt?.toISOString() ?? null,
          accuracyM: c.photoAccuracyM,
          photo: hasPosition ? { lat: c.photoLat!, lng: c.photoLng! } : null,
          exif: exifPoint,
          gpsM: d.gpsM,
          exifM: d.exifM,
          disagreeM: d.disagreeM,
          warnings,
        },
        note: c.note,
        infoRequest: c.infoRequest,
        reason: c.reason,
        decidedAt: c.decidedAt?.toISOString() ?? null,
        decidedBy: c.decidedBy,
        transferId: transfer?.id ?? null,
        otherOpenClaims: others.map((o) => ({
          id: o.id,
          status: o.status,
          createdAt: o.createdAt.toISOString(),
          claimant: { id: o.claimant.id, phoneMasked: maskPhone(o.claimant.phone) },
        })),
        dismissedMatches: dismissedIds
          .map((pid) => dismissed.find((p) => p.id === pid))
          .filter((p): p is NonNullable<typeof p> => !!p),
        history: events.map((e) => ({
          id: e.id,
          at: e.at.toISOString(),
          actorId: e.actorId,
          actorDomain: e.actorDomain,
          action: e.action,
          reason: e.reason,
          before: e.before,
          after: e.after,
        })),
      },
    }
  }

  /** POST /platform/claims/:id/start-review: PENDING to UNDER_REVIEW. */
  async startReview(id: string, officerId: string) {
    const claim = await this.load(this.prisma, id)
    if (claim.status !== ClaimStatus.PENDING || !canMoveClaim(claim.status, ClaimStatus.UNDER_REVIEW))
      throw new ConflictException(`Only a pending claim can be taken into review (this one is ${claim.status})`)
    await this.prisma.$transaction(async (tx) => {
      await this.move(tx, id, [ClaimStatus.PENDING], { status: ClaimStatus.UNDER_REVIEW })
      await audit(
        tx,
        officer(officerId),
        'claim.review_started',
        { type: 'ClaimRequest', id },
        { before: { status: claim.status }, after: { status: ClaimStatus.UNDER_REVIEW } },
      )
    })
    return this.get(id)
  }

  /** POST /platform/claims/:id/more-info */
  async moreInfo(id: string, officerId: string, dto: MoreInfoDto) {
    const claim = await this.load(this.prisma, id)
    this.assertCanMove(claim.status, ClaimStatus.MORE_INFO_REQUIRED)
    await this.prisma.$transaction(async (tx) => {
      await this.move(tx, id, statusesThatMoveTo(ClaimStatus.MORE_INFO_REQUIRED), {
        status: ClaimStatus.MORE_INFO_REQUIRED,
        infoRequest: dto.text,
      })
      await audit(
        tx,
        officer(officerId),
        'claim.info_requested',
        { type: 'ClaimRequest', id },
        {
          before: { status: claim.status },
          after: { status: ClaimStatus.MORE_INFO_REQUIRED, infoRequest: dto.text },
        },
      )
    })
    return this.get(id)
  }

  /** POST /platform/claims/:id/phone-check: only while the claim is open. */
  async phoneCheck(id: string, officerId: string, dto: PhoneCheckDto, now = new Date()) {
    const claim = await this.load(this.prisma, id)
    if (!OPEN_CLAIM_STATUSES.includes(claim.status))
      throw new ConflictException(`This claim is already decided (${claim.status})`)
    const result = PhoneCheck[dto.result]
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.claimRequest.updateMany({
        where: { id, status: { in: OPEN_CLAIM_STATUSES } },
        data: {
          phoneCheck: result,
          ...(dto.note ? { note: appendNote(claim.note, 'Phone check', dto.note, now) } : {}),
        },
      })
      if (res.count !== 1) throw new ConflictException('This claim is already decided')
      await audit(
        tx,
        officer(officerId),
        'claim.phone_checked',
        { type: 'ClaimRequest', id },
        {
          before: { phoneCheck: claim.phoneCheck },
          after: { phoneCheck: result, ...(dto.note ? { note: dto.note } : {}) },
        },
      )
    })
    return this.get(id)
  }

  /**
   * POST /platform/claims/:id/approve. A claim makes its claimant the Owner
   * of a business without one, holds the other open claims for review, and on
   * an owned business opens a DISPUTED ownership transfer instead (409
   * TRANSFER_OPEN if one is already open); a draft goes
   * live (business and branch ACTIVE, VERIFIED). One transaction under the
   * business lock; the guarded status update lets only one approval win.
   */
  async approve(id: string, officerId: string, dto: ApproveClaimDto, now = new Date()) {
    const first = await this.load(this.prisma, id)
    // Plan: retrying an approval of the same claim is a no-op.
    if (first.status === ClaimStatus.APPROVED) return this.get(id)
    this.assertCanMove(first.status, ClaimStatus.APPROVED)
    const actor = officer(officerId)

    await this.prisma.$transaction(async (tx) => {
      await lockBusiness(tx, first.businessId)
      const claim = await this.load(tx, id)
      if (claim.status === ClaimStatus.APPROVED) return // approved by a retry a moment ago
      this.assertCanMove(claim.status, ClaimStatus.APPROVED)
      const isDraft = claim.business.status === BusinessStatus.DRAFT
      let ownerUserId: string | undefined

      if (!isDraft) {
        // D1: a listed number must have been called and confirmed.
        if (claim.place.phone?.trim() && claim.phoneCheck !== PhoneCheck.CONFIRMED)
          throw new UnprocessableEntityException({
            statusCode: 422,
            error: 'Unprocessable Entity',
            message: 'Call the listed phone and record that it was confirmed first',
            code: 'PHONE_CHECK_REQUIRED',
          })
        // A claim never changes an existing Owner: the approval opens a disputed
        // transfer (P2.9) for the admin to decide, and creates no membership.
        ownerUserId = (
          await tx.businessMembership.findFirst({
            where: {
              businessId: claim.businessId,
              role: BusinessRole.OWNER,
              status: MembershipStatus.ACTIVE,
            },
            select: { userId: true },
          })
        )?.userId
        if (ownerUserId === claim.claimantId)
          throw conflict('ALREADY_OWNER', 'The claimant is already the Owner of this business')
        if (ownerUserId) {
          const open = await tx.ownershipTransfer.findFirst({
            where: { businessId: claim.businessId, status: { in: OPEN_TRANSFER_STATUSES } },
            select: { id: true },
          })
          if (open) throw conflict('TRANSFER_OPEN', TRANSFER_OPEN_MESSAGE)
        }
      }

      await this.move(tx, id, statusesThatMoveTo(ClaimStatus.APPROVED), {
        status: ClaimStatus.APPROVED,
        decidedById: officerId,
        decidedAt: now,
        ...(dto.note ? { note: appendNote(claim.note, 'Approval note', dto.note, now) } : {}),
      })

      if (isDraft) {
        await transitionBusiness(tx, {
          businessId: claim.businessId,
          version: claim.business.version,
          change: { kind: 'status', to: BusinessStatus.ACTIVE },
          actor,
          reason: 'Draft approved',
        })
        await markVerified(tx, { businessId: claim.businessId, actor, reason: 'Draft approved' })
        await changeBranchStatus(tx, {
          businessId: claim.businessId,
          placeId: claim.placeId,
          to: BranchStatus.ACTIVE,
          actor,
          reason: 'Draft approved',
        })
        await audit(
          tx,
          actor,
          'business.draft_approved',
          { type: 'Business', id: claim.businessId },
          {
            before: {
              status: BusinessStatus.DRAFT,
              verification: claim.business.verification,
              branchStatus: BranchStatus.DRAFT,
            },
            after: {
              status: BusinessStatus.ACTIVE,
              verification: VerificationStatus.VERIFIED,
              branchStatus: BranchStatus.ACTIVE,
              claimRequestId: id,
              placeId: claim.placeId,
            },
          },
        )
      } else if (ownerUserId) {
        await openTransfer(tx, {
          businessId: claim.businessId,
          fromUserId: ownerUserId,
          toUserId: claim.claimantId,
          status: 'DISPUTED',
          previousOwnerStays: true,
          claimId: id,
          reason: CLAIM_ON_OWNED_REASON,
          actor,
        })
        await this.holdOthers(tx, claim.businessId, id, actor, now)
      } else {
        await joinBusiness(tx, {
          businessId: claim.businessId,
          userId: claim.claimantId,
          role: BusinessRole.OWNER,
          source: 'ONLINE_CLAIM',
          placeIds: [],
          actor,
          reason: `Claim ${id} approved`,
          conflictMessage: 'The claimant already belongs to this business',
        })
        await markVerified(tx, { businessId: claim.businessId, actor, reason: `Claim ${id} approved` })
        await upgradeToPlaceOwner(tx, claim.claimantId, actor, `Claim ${id} approved`)
        await this.holdOthers(tx, claim.businessId, id, actor, now)
      }

      await audit(
        tx,
        actor,
        'claim.approved',
        { type: 'ClaimRequest', id },
        {
          before: { status: claim.status },
          after: {
            status: ClaimStatus.APPROVED,
            kind: kindOf(claim.business.status),
            businessId: claim.businessId,
            placeId: claim.placeId,
            ...(dto.note ? { note: dto.note } : {}),
          },
        },
      )
    })
    return this.get(id)
  }

  /**
   * POST /platform/claims/:id/reject. A rejected draft keeps its business
   * in DRAFT with verification REJECTED, so the owner can fix and resubmit.
   * `duplicateOfPlaceId` (D5) is recorded in the reason and the audit.
   */
  async reject(id: string, officerId: string, dto: RejectClaimDto, now = new Date()) {
    const first = await this.load(this.prisma, id)
    this.assertCanMove(first.status, ClaimStatus.REJECTED)
    let duplicate: { id: string; name: string } | null = null
    if (dto.duplicateOfPlaceId) {
      duplicate = await this.prisma.place.findUnique({
        where: { id: dto.duplicateOfPlaceId },
        select: { id: true, name: true },
      })
      if (!duplicate) throw new UnprocessableEntityException('The place it duplicates does not exist')
    }
    const reason = duplicate
      ? `${dto.reason}\n\nDuplicate of an existing place: ${duplicate.name} (${duplicate.id})`
      : dto.reason
    const actor = officer(officerId)

    await this.prisma.$transaction(async (tx) => {
      await lockBusiness(tx, first.businessId)
      const claim = await this.load(tx, id)
      this.assertCanMove(claim.status, ClaimStatus.REJECTED)
      await this.move(tx, id, statusesThatMoveTo(ClaimStatus.REJECTED), {
        status: ClaimStatus.REJECTED,
        decidedById: officerId,
        decidedAt: now,
        reason,
      })
      const isDraft = claim.business.status === BusinessStatus.DRAFT
      if (isDraft) {
        const res = await tx.business.updateMany({
          where: { id: claim.businessId, status: BusinessStatus.DRAFT },
          data: { verification: VerificationStatus.REJECTED, version: { increment: 1 } },
        })
        if (res.count !== 1) throw new ConflictException('This business is no longer a draft')
        await audit(
          tx,
          actor,
          'business.draft_rejected',
          { type: 'Business', id: claim.businessId },
          {
            before: { verification: claim.business.verification },
            after: {
              verification: VerificationStatus.REJECTED,
              claimRequestId: id,
              ...(duplicate ? { duplicateOfPlaceId: duplicate.id } : {}),
            },
            reason,
          },
        )
      }
      await audit(
        tx,
        actor,
        'claim.rejected',
        { type: 'ClaimRequest', id },
        {
          before: { status: claim.status },
          after: {
            status: ClaimStatus.REJECTED,
            kind: kindOf(claim.business.status),
            reason: dto.reason,
            ...(duplicate ? { duplicateOfPlaceId: duplicate.id } : {}),
          },
          reason,
        },
      )
    })
    return this.get(id)
  }

  /** Every other open claim on the business, now that it has an Owner. */
  /**
   * Plan (P2 claim rules): approving one claim neither approves nor rejects
   * the others. They move to UNDER_REVIEW with a note, because the business
   * now has an Owner; approving one of them later opens a disputed transfer
   * (P2.9), or is refused with TRANSFER_OPEN while one is open. One already
   * held with this note is left as it is.
   */
  private async holdOthers(tx: Tx, businessId: string, approvedId: string, actor: Actor, now: Date) {
    const others = await tx.claimRequest.findMany({
      where: { businessId, id: { not: approvedId }, status: { in: OPEN_CLAIM_STATUSES } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, status: true, note: true },
    })
    for (const o of others) {
      if (o.status === ClaimStatus.UNDER_REVIEW && o.note?.includes(OTHER_APPROVED_NOTE)) continue
      const res = await tx.claimRequest.updateMany({
        where: { id: o.id, status: o.status },
        data: {
          status: ClaimStatus.UNDER_REVIEW,
          note: appendNote(o.note, 'Review note', OTHER_APPROVED_NOTE, now),
        },
      })
      if (res.count !== 1) continue // changed a moment ago (e.g. withdrawn by its claimant)
      await audit(
        tx,
        actor,
        'claim.held_for_review',
        { type: 'ClaimRequest', id: o.id },
        {
          before: { status: o.status },
          after: { status: ClaimStatus.UNDER_REVIEW, approvedClaimId: approvedId },
          reason: OTHER_APPROVED_NOTE,
        },
      )
    }
  }

  private async load(db: Pick<Prisma.TransactionClient, 'claimRequest'>, id: string) {
    const claim = await db.claimRequest.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        businessId: true,
        placeId: true,
        claimantId: true,
        phoneCheck: true,
        note: true,
        place: { select: { phone: true } },
        business: { select: { status: true, verification: true, version: true } },
      },
    })
    if (!claim) throw new NotFoundException('Claim not found')
    return claim
  }

  private assertCanMove(from: ClaimStatus, to: ClaimStatus) {
    if (!canMoveClaim(from, to))
      throw new ConflictException(`A claim that is ${from} can not be moved to ${to}`)
  }

  /** The guarded update: a concurrent decision makes this a 409, not a second win. */
  private async move(tx: Tx, id: string, from: ClaimStatus[], data: Prisma.ClaimRequestUpdateManyMutationInput & Prisma.ClaimRequestUncheckedUpdateManyInput) {
    const res = await tx.claimRequest.updateMany({ where: { id, status: { in: from } }, data })
    if (res.count !== 1)
      throw new ConflictException('This claim was changed by someone else; reload')
  }
}

/** The place ids a draft's creator dismissed, from its `business.draft_created` audit. */
function dismissedIdsOf(after: unknown): string[] {
  const ids = (after as { notDuplicateOf?: unknown } | null | undefined)?.notDuplicateOf
  return Array.isArray(ids) ? ids.filter((i): i is string => typeof i === 'string') : []
}
