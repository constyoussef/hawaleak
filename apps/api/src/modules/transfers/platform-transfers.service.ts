import { Injectable, NotFoundException } from '@nestjs/common'
import type {
  PlatformTransferDetail,
  PlatformTransferList,
  PlatformTransferResponse,
  PlatformTransferRow,
} from '@hawaleak/types'
import { BusinessRole, MembershipStatus, Prisma, TransferStatus } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { type Actor, lockBusiness } from '../business/memberships'
import { maskPhone } from '../claims/phone-mask'
import { resolveRecipient } from './recipient'
import { conflict } from './transfer-errors'
import { cancelTransfer, completeTransfer, openTransfer } from './transfer-ops'
import { OPEN_TRANSFER_STATUSES } from './transfer-transitions'
import {
  DEFAULT_TRANSFER_LIMIT,
  type DecideTransferDto,
  type PlatformCreateTransferDto,
  type TransferListQueryDto,
} from './transfers.dto'

const officer = (id: string): Actor => ({ id, domain: 'platform' })
const HISTORY_LIMIT = 50

const ROW_SELECT = {
  id: true,
  status: true,
  previousOwnerStays: true,
  claimId: true,
  createdAt: true,
  updatedAt: true,
  acceptedAt: true,
  completesAt: true,
  reason: true,
  business: { select: { id: true, name: true, nameAr: true } },
  fromUser: { select: { id: true, phone: true } },
  toUser: { select: { id: true, phone: true } },
} satisfies Prisma.OwnershipTransferSelect

type RowData = Prisma.OwnershipTransferGetPayload<{ select: typeof ROW_SELECT }>

const toRow = (t: RowData): PlatformTransferRow => ({
  id: t.id,
  status: t.status,
  business: t.business,
  from: t.fromUser ? { id: t.fromUser.id, phoneMasked: maskPhone(t.fromUser.phone) } : null,
  to: { id: t.toUser.id, phoneMasked: maskPhone(t.toUser.phone) },
  previousOwnerStays: t.previousOwnerStays,
  claimId: t.claimId,
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
  acceptedAt: t.acceptedAt?.toISOString() ?? null,
  completesAt: t.completesAt?.toISOString() ?? null,
  reason: t.reason,
})

/**
 * The platform side of ownership transfers (P2.9): the queue, the detail,
 * opening one on an Owner's request (D7), deciding a dispute and cancelling.
 * Decisions need a reason; completion is the one function the job uses too.
 */
@Injectable()
export class PlatformTransfersService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /platform/transfers: open ones by default, oldest first. */
  async list(q: TransferListQueryDto): Promise<PlatformTransferList> {
    const limit = q.limit ?? DEFAULT_TRANSFER_LIMIT
    const rows = await this.prisma.ownershipTransfer.findMany({
      where: { status: q.status ?? { in: OPEN_TRANSFER_STATUSES } },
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

  /** GET /platform/transfers/:id */
  async get(id: string): Promise<PlatformTransferResponse> {
    const t = await this.prisma.ownershipTransfer.findUnique({
      where: { id },
      select: {
        ...ROW_SELECT,
        businessId: true,
        decidedBy: { select: { id: true, email: true } },
        claim: { select: { id: true, status: true } },
      },
    })
    if (!t) throw new NotFoundException('Transfer not found')
    const events = await this.prisma.auditEvent.findMany({
      where: {
        OR: [
          { entityType: 'Business', entityId: t.businessId },
          { entityType: 'OwnershipTransfer', entityId: id },
        ],
      },
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      take: HISTORY_LIMIT,
    })
    const data: PlatformTransferDetail = {
      ...toRow(t),
      decidedBy: t.decidedBy,
      claim: t.claim,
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
    }
    return { data }
  }

  /**
   * POST /platform/transfers (D7): the admin opens it on the Owner's request.
   * A business with no Owner is claimed, not transferred (409 NO_OWNER).
   */
  async create(officerId: string, dto: PlatformCreateTransferDto): Promise<PlatformTransferResponse> {
    const id = await this.prisma.$transaction(async (tx) => {
      const business = await tx.business.findUnique({
        where: { id: dto.businessId },
        select: { id: true },
      })
      if (!business) throw new NotFoundException('Business not found')
      await lockBusiness(tx, dto.businessId)
      const owner = await tx.businessMembership.findFirst({
        where: { businessId: dto.businessId, role: BusinessRole.OWNER, status: MembershipStatus.ACTIVE },
        select: { userId: true },
      })
      if (!owner)
        throw conflict('NO_OWNER', 'This business has no Owner; it is claimed, not transferred')
      const to = await resolveRecipient(tx, dto.toPhone, owner.userId)
      return openTransfer(tx, {
        businessId: dto.businessId,
        fromUserId: owner.userId,
        toUserId: to.id,
        status: 'REQUESTED',
        previousOwnerStays: dto.previousOwnerStays ?? true,
        reason: dto.reason,
        actor: officer(officerId),
      })
    })
    return this.get(id)
  }

  /** POST /platform/transfers/:id/decide: DISPUTED only; COMPLETE runs the completion. */
  async decide(id: string, officerId: string, dto: DecideTransferDto): Promise<PlatformTransferResponse> {
    await this.prisma.$transaction(async (tx) => {
      if (dto.outcome === 'COMPLETE') {
        await completeTransfer(tx, id, {
          actor: officer(officerId),
          reason: dto.reason,
          decidedById: officerId,
          requireStatus: [TransferStatus.DISPUTED],
        })
      } else {
        await cancelTransfer(tx, id, 'platformCancel', {
          actor: officer(officerId),
          reason: dto.reason,
          decidedById: officerId,
          requireStatus: [TransferStatus.DISPUTED],
        })
      }
    })
    return this.get(id)
  }

  /** POST /platform/transfers/:id/cancel: REQUESTED or ACCEPTED (a dispute is decided, not cancelled). */
  async cancel(id: string, officerId: string, reason: string): Promise<PlatformTransferResponse> {
    await this.prisma.$transaction((tx) =>
      cancelTransfer(tx, id, 'platformCancel', {
        actor: officer(officerId),
        reason,
        decidedById: officerId,
        requireStatus: [TransferStatus.REQUESTED, TransferStatus.ACCEPTED],
      }),
    )
    return this.get(id)
  }
}
