import { Injectable, NotFoundException } from '@nestjs/common'
import type { MyTransfer, MyTransferResponse, MyTransfersResponse } from '@hawaleak/types'
import { Prisma, TransferStatus } from '@prisma/client'
import { PrismaService } from '../../prisma.service'
import { BusinessAccess } from '../business/business-access.service'
import { type Actor, audit, lockBusiness } from '../business/memberships'
import { maskPhone } from '../claims/phone-mask'
import { resolveRecipient } from './recipient'
import { conflict } from './transfer-errors'
import { cancelTransfer, moveTransfer, openTransfer } from './transfer-ops'
import {
  OPEN_TRANSFER_STATUSES,
  type TransferAction,
  canDoTransfer,
  coolingOffMs,
} from './transfer-transitions'
import type { CreateTransferDto } from './transfers.dto'

type Tx = Prisma.TransactionClient

const user = (id: string): Actor => ({ id, domain: 'business' })

const MY_LIMIT = 50

const MY_SELECT = {
  id: true,
  status: true,
  fromUserId: true,
  toUserId: true,
  previousOwnerStays: true,
  createdAt: true,
  acceptedAt: true,
  completesAt: true,
  reason: true,
  claimId: true,
  business: { select: { id: true, name: true, nameAr: true } },
  fromUser: { select: { phone: true } },
  toUser: { select: { phone: true } },
} satisfies Prisma.OwnershipTransferSelect

type MyRow = Prisma.OwnershipTransferGetPayload<{ select: typeof MY_SELECT }>

/** The transfer as `me` sees it: which way it goes and the other side's masked phone. */
export function toMyTransfer(t: MyRow, me: string): MyTransfer {
  const incoming = t.toUserId === me
  const other = incoming ? t.fromUser : t.toUser
  return {
    id: t.id,
    status: t.status,
    direction: incoming ? 'incoming' : 'outgoing',
    business: t.business,
    otherPartyPhoneMasked: other ? maskPhone(other.phone) : null,
    previousOwnerStays: t.previousOwnerStays,
    createdAt: t.createdAt.toISOString(),
    acceptedAt: t.acceptedAt?.toISOString() ?? null,
    completesAt: t.completesAt?.toISOString() ?? null,
    reason: t.reason,
    fromClaim: t.claimId !== null,
  }
}

/**
 * Ownership transfers for the people in them (P2.9): the Owner starts,
 * cancels and objects through the business; the recipient (and the Owner)
 * work through `/me/transfers`. Every change is a guarded update inside the
 * business lock, so two people (or the job) can never both win.
 */
@Injectable()
export class TransfersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccess,
  ) {}

  // ── The Owner, through the business ──────────────────────────────────

  /** POST /businesses/:id/transfer */
  async create(userId: string, businessId: string, dto: CreateTransferDto): Promise<MyTransferResponse> {
    await this.access.require(userId, businessId, 'ownership.transfer')
    const id = await this.prisma.$transaction(async (tx) => {
      await lockBusiness(tx, businessId)
      // Re-check under the lock: the Owner may have changed a moment ago.
      const owner = await tx.businessMembership.findFirst({
        where: { businessId, userId, role: 'OWNER', status: 'ACTIVE' },
        select: { id: true },
      })
      if (!owner) throw new NotFoundException(`Business ${businessId} not found`)
      const to = await resolveRecipient(tx, dto.toPhone, userId)
      return openTransfer(tx, {
        businessId,
        fromUserId: userId,
        toUserId: to.id,
        status: 'REQUESTED',
        previousOwnerStays: dto.previousOwnerStays ?? true,
        actor: user(userId),
      })
    })
    return { data: await this.mineById(id, userId) }
  }

  /** POST /businesses/:id/transfer/:transferId/cancel: REQUESTED only. */
  async cancel(userId: string, businessId: string, transferId: string): Promise<MyTransferResponse> {
    await this.access.require(userId, businessId, 'ownership.transfer')
    await this.prisma.$transaction(async (tx) => {
      await this.requireOfBusiness(tx, transferId, businessId)
      await cancelTransfer(tx, transferId, 'cancel', {
        actor: user(userId),
        reason: 'Cancelled by the Owner',
        decidedById: userId,
        requireStatus: [TransferStatus.REQUESTED],
      })
    })
    return { data: await this.mineById(transferId, userId) }
  }

  /** POST /businesses/:id/transfer/:transferId/object */
  async objectAsOwner(
    userId: string,
    businessId: string,
    transferId: string,
    reason: string,
  ): Promise<MyTransferResponse> {
    await this.access.require(userId, businessId, 'ownership.transfer')
    await this.prisma.$transaction(async (tx) => {
      await this.requireOfBusiness(tx, transferId, businessId)
      await this.object(tx, transferId, userId, reason)
    })
    return { data: await this.mineById(transferId, userId) }
  }

  // ── Either side, through the account ─────────────────────────────────

  /** GET /me/transfers: my open transfers, incoming and outgoing, newest first. */
  async mine(userId: string): Promise<MyTransfersResponse> {
    const rows = await this.prisma.ownershipTransfer.findMany({
      where: {
        status: { in: OPEN_TRANSFER_STATUSES },
        OR: [{ toUserId: userId }, { fromUserId: userId }],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MY_LIMIT,
      select: MY_SELECT,
    })
    return { data: rows.map((r) => toMyTransfer(r, userId)) }
  }

  /** POST /me/transfers/:id/accept: only the recipient; REQUESTED to ACCEPTED. */
  async accept(userId: string, transferId: string, now = new Date()): Promise<MyTransferResponse> {
    await this.prisma.$transaction(async (tx) => {
      const t = await this.lockAndLoad(tx, transferId, (x) => x.toUserId === userId)
      this.assertCan(t.status, 'accept')
      const completesAt = new Date(now.getTime() + coolingOffMs())
      await moveTransfer(tx, transferId, 'accept', {
        status: TransferStatus.ACCEPTED,
        acceptedAt: now,
        completesAt,
      })
      await audit(
        tx,
        user(userId),
        'transfer.accepted',
        { type: 'OwnershipTransfer', id: transferId },
        {
          before: { status: t.status },
          after: {
            status: TransferStatus.ACCEPTED,
            acceptedAt: now.toISOString(),
            completesAt: completesAt.toISOString(),
          },
        },
      )
    })
    return { data: await this.mineById(transferId, userId) }
  }

  /** POST /me/transfers/:id/object: the recipient or the Owner; REQUESTED or ACCEPTED to DISPUTED. */
  async objectAsParty(userId: string, transferId: string, reason: string): Promise<MyTransferResponse> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockAndLoad(tx, transferId, (x) => x.toUserId === userId || x.fromUserId === userId)
      await this.object(tx, transferId, userId, reason)
    })
    return { data: await this.mineById(transferId, userId) }
  }

  // ── shared ───────────────────────────────────────────────────────────

  private async object(tx: Tx, transferId: string, userId: string, reason: string) {
    // Re-read under the lock for the status.
    const t = await tx.ownershipTransfer.findUniqueOrThrow({
      where: { id: transferId },
      select: { status: true },
    })
    this.assertCan(t.status, 'object')
    await moveTransfer(tx, transferId, 'object', { status: TransferStatus.DISPUTED, reason })
    await audit(
      tx,
      user(userId),
      'transfer.disputed',
      { type: 'OwnershipTransfer', id: transferId },
      { before: { status: t.status }, after: { status: TransferStatus.DISPUTED }, reason },
    )
  }

  /** Locks the transfer's business, then loads it; 404 unless `allowed` (so others can't probe ids). */
  private async lockAndLoad(
    tx: Tx,
    transferId: string,
    allowed: (t: { fromUserId: string | null; toUserId: string }) => boolean,
  ) {
    const first = await tx.ownershipTransfer.findUnique({
      where: { id: transferId },
      select: { businessId: true, fromUserId: true, toUserId: true },
    })
    if (!first || !allowed(first)) throw new NotFoundException('Transfer not found')
    await lockBusiness(tx, first.businessId)
    const t = await tx.ownershipTransfer.findUnique({
      where: { id: transferId },
      select: { id: true, status: true, businessId: true, fromUserId: true, toUserId: true },
    })
    if (!t || !allowed(t)) throw new NotFoundException('Transfer not found')
    return t
  }

  private async requireOfBusiness(tx: Tx, transferId: string, businessId: string) {
    const t = await tx.ownershipTransfer.findUnique({
      where: { id: transferId },
      select: { businessId: true },
    })
    if (!t || t.businessId !== businessId) throw new NotFoundException('Transfer not found')
    await lockBusiness(tx, businessId)
  }

  private assertCan(status: TransferStatus, action: TransferAction) {
    if (!canDoTransfer(status, action))
      throw conflict('TRANSFER_CLOSED', `A transfer that is ${status} can not do this`)
  }

  private async mineById(id: string, userId: string): Promise<MyTransfer> {
    const row = await this.prisma.ownershipTransfer.findUniqueOrThrow({
      where: { id },
      select: MY_SELECT,
    })
    return toMyTransfer(row, userId)
  }
}
