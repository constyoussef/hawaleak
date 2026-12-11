import 'reflect-metadata'
import { NotFoundException } from '@nestjs/common'
import { PERMISSION_KEY } from '../auth/permission.decorator'
import { BusinessAccess } from '../business/business-access.service'
import { PlatformTransfersService } from './platform-transfers.service'
import {
  BusinessTransfersController,
  MeTransfersController,
  PlatformTransfersController,
} from './transfers.controller'
import { TransfersService } from './transfers.service'

jest.mock('../business/memberships', () => ({
  ...jest.requireActual('../business/memberships'),
  lockBusiness: jest.fn(),
}))

const NOW = new Date('2027-01-10T10:00:00Z')

type Row = Record<string, any>
const baseRow = (over: Row = {}): Row => ({
  id: 't1',
  businessId: 'b1',
  status: 'REQUESTED',
  fromUserId: 'owner-1',
  toUserId: 'new-1',
  previousOwnerStays: true,
  createdAt: new Date('2027-01-09T10:00:00Z'),
  updatedAt: new Date('2027-01-09T10:00:00Z'),
  acceptedAt: null,
  completesAt: null,
  reason: null,
  claimId: null,
  business: { id: 'b1', name: 'Biz', nameAr: 'بيز' },
  fromUser: { id: 'owner-1', phone: '+201011111111' },
  toUser: { id: 'new-1', phone: '+201022222222' },
  ...over,
})

/** Memberships by user: who is what in business b1. */
const MEMBERS: Record<string, { role: string }> = {
  'owner-1': { role: 'OWNER' },
  'admin-1': { role: 'ADMIN' },
  'editor-1': { role: 'EDITOR' },
}

function setup() {
  const state = { row: baseRow() as Row, users: new Map<string, Row>() }
  state.users.set('+201022222222', { id: 'new-1', role: 'USER' })
  state.users.set('+201033333333', { id: 'staff-1', role: 'DATA_ENTRY' })
  state.users.set('+201044444444', { id: 'admin-user', role: 'ADMIN' })
  state.users.set('+201011111111', { id: 'owner-1', role: 'PLACE_OWNER' })

  const audits: Row[] = []
  const prisma: any = {
    user: { findUnique: jest.fn(async ({ where }: any) => state.users.get(where.phone) ?? null) },
    business: { findUnique: jest.fn(async ({ where }: any) => (where.id === 'b1' ? { id: 'b1' } : null)) },
    businessMembership: {
      findUnique: jest.fn(async ({ where }: any) => {
        const k = where.businessId_userId
        const m = k.businessId === 'b1' ? MEMBERS[k.userId] : undefined
        return m
          ? { id: `m-${k.userId}`, businessId: 'b1', userId: k.userId, role: m.role, status: 'ACTIVE', version: 1, branches: [], business: { status: 'ACTIVE' } }
          : null
      }),
      findFirst: jest.fn(async ({ where }: any) =>
        where.userId && where.userId !== 'owner-1' ? null : { id: 'm-owner-1', userId: 'owner-1' },
      ),
    },
    ownershipTransfer: {
      findFirst: jest.fn(async () => null),
      findMany: jest.fn(async () => [state.row]),
      findUnique: jest.fn(async ({ where }: any) => (where.id === state.row.id ? state.row : null)),
      findUniqueOrThrow: jest.fn(async () => state.row),
      create: jest.fn(async ({ data }: any) => {
        state.row = baseRow({ id: 't-new', ...data })
        return { id: 't-new' }
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (!where.status.in.includes(state.row.status)) return { count: 0 }
        const { version: _v, ...rest } = data
        Object.assign(state.row, rest)
        return { count: 1 }
      }),
    },
    auditEvent: { create: jest.fn(async ({ data }: any) => void audits.push(data)), findMany: jest.fn(async () => []) },
    $transaction: jest.fn((fn: any) => fn(prisma)),
  }
  const access = new BusinessAccess(prisma)
  const transfers = new TransfersService(prisma, access)
  const platform = new PlatformTransfersService(prisma)
  return { state, prisma, audits, transfers, platform }
}

const code = async (p: Promise<unknown>) => ((await p.catch((e) => e)) as any).getResponse?.()

describe('Owner routes (P2.9)', () => {
  it('starts a transfer to an existing account: REQUESTED, previousOwnerStays defaults to true', async () => {
    const { transfers, prisma, audits } = setup()
    const res = await transfers.create('owner-1', 'b1', { toPhone: '010 2222 2222' })
    expect(prisma.ownershipTransfer.create.mock.calls[0][0].data).toMatchObject({
      businessId: 'b1',
      fromUserId: 'owner-1',
      toUserId: 'new-1',
      status: 'REQUESTED',
      previousOwnerStays: true,
    })
    expect(audits[0]).toMatchObject({ action: 'transfer.requested', actorId: 'owner-1', actorDomain: 'business' })
    expect(res.data).toMatchObject({ direction: 'outgoing', otherPartyPhoneMasked: '+20 10•••••222', status: 'REQUESTED' })
  })

  it('previousOwnerStays: false is kept', async () => {
    const { transfers, prisma } = setup()
    await transfers.create('owner-1', 'b1', { toPhone: '+201022222222', previousOwnerStays: false })
    expect(prisma.ownershipTransfer.create.mock.calls[0][0].data.previousOwnerStays).toBe(false)
  })

  it('refuses a recipient with no account: 422 RECIPIENT_NOT_FOUND', async () => {
    const { transfers, prisma } = setup()
    const body = await code(transfers.create('owner-1', 'b1', { toPhone: '+201055555555' }))
    expect(body).toMatchObject({ statusCode: 422, code: 'RECIPIENT_NOT_FOUND' })
    expect(prisma.ownershipTransfer.create).not.toHaveBeenCalled()
  })

  it('a staff account gets the very same refusal as an unknown number (no role leak)', async () => {
    const { transfers } = setup()
    const unknown = await code(transfers.create('owner-1', 'b1', { toPhone: '+201055555555' }))
    for (const phone of ['+201033333333', '+201044444444']) {
      expect(await code(transfers.create('owner-1', 'b1', { toPhone: phone }))).toEqual(unknown)
    }
  })

  it('refuses the Owner themselves and a malformed number: 422 RECIPIENT_INVALID', async () => {
    const { transfers } = setup()
    expect(await code(transfers.create('owner-1', 'b1', { toPhone: '01011111111' }))).toMatchObject({ code: 'RECIPIENT_INVALID' })
    expect(await code(transfers.create('owner-1', 'b1', { toPhone: 'abc' }))).toMatchObject({ statusCode: 422, code: 'RECIPIENT_INVALID' })
  })

  it('409 TRANSFER_OPEN when the business already has an open transfer', async () => {
    const { transfers, prisma } = setup()
    prisma.ownershipTransfer.findFirst.mockResolvedValue({ id: 'open' })
    expect(await code(transfers.create('owner-1', 'b1', { toPhone: '+201022222222' }))).toMatchObject({ statusCode: 409, code: 'TRANSFER_OPEN' })
    expect(prisma.ownershipTransfer.create).not.toHaveBeenCalled()
  })

  it.each(['admin-1', 'editor-1', 'stranger'])('refused (404) for %s: only the Owner may transfer', async (who) => {
    const { transfers, prisma } = setup()
    await expect(transfers.create(who, 'b1', { toPhone: '+201022222222' })).rejects.toBeInstanceOf(NotFoundException)
    await expect(transfers.cancel(who, 'b1', 't1')).rejects.toBeInstanceOf(NotFoundException)
    await expect(transfers.objectAsOwner(who, 'b1', 't1', 'no')).rejects.toBeInstanceOf(NotFoundException)
    expect(prisma.ownershipTransfer.create).not.toHaveBeenCalled()
    expect(prisma.ownershipTransfer.updateMany).not.toHaveBeenCalled()
  })

  it('the Owner cancels a REQUESTED transfer', async () => {
    const { transfers, state, audits } = setup()
    const res = await transfers.cancel('owner-1', 'b1', 't1')
    expect(state.row).toMatchObject({ status: 'CANCELLED', decidedById: 'owner-1' })
    expect(audits.map((a) => a.action)).toEqual(['transfer.cancelled'])
    expect(res.data.status).toBe('CANCELLED')
  })

  it.each(['ACCEPTED', 'DISPUTED', 'COMPLETED', 'CANCELLED'])('the Owner can not cancel a %s transfer (409 TRANSFER_CLOSED)', async (status) => {
    const { transfers, state } = setup()
    state.row.status = status
    expect(await code(transfers.cancel('owner-1', 'b1', 't1'))).toMatchObject({ code: 'TRANSFER_CLOSED' })
    expect(state.row.status).toBe(status)
  })

  it("another business's transfer id is a 404", async () => {
    const { transfers } = setup()
    await expect(transfers.cancel('owner-1', 'b1', 'nope')).rejects.toBeInstanceOf(NotFoundException)
    const { transfers: t2, state } = setup()
    state.row.businessId = 'b2'
    await expect(t2.cancel('owner-1', 'b1', 't1')).rejects.toBeInstanceOf(NotFoundException)
  })

  it.each(['REQUESTED', 'ACCEPTED'])('the Owner objects to a %s transfer: DISPUTED with the reason', async (status) => {
    const { transfers, state, audits } = setup()
    state.row.status = status
    await transfers.objectAsOwner('owner-1', 'b1', 't1', 'I changed my mind')
    expect(state.row).toMatchObject({ status: 'DISPUTED', reason: 'I changed my mind' })
    expect(audits[0]).toMatchObject({ action: 'transfer.disputed', reason: 'I changed my mind' })
  })

  it.each(['DISPUTED', 'COMPLETED', 'CANCELLED'])('the Owner can not object to a %s transfer', async (status) => {
    const { transfers, state } = setup()
    state.row.status = status
    expect(await code(transfers.objectAsOwner('owner-1', 'b1', 't1', 'x'))).toMatchObject({ statusCode: 409 })
  })
})

describe('Recipient routes (P2.9)', () => {
  it('GET /me/transfers: open ones, as incoming for the recipient and outgoing for the Owner, never a full phone', async () => {
    const { transfers, prisma } = setup()
    const incoming = await transfers.mine('new-1')
    expect(prisma.ownershipTransfer.findMany.mock.calls[0][0].where).toEqual({
      status: { in: ['REQUESTED', 'ACCEPTED', 'DISPUTED'] },
      OR: [{ toUserId: 'new-1' }, { fromUserId: 'new-1' }],
    })
    expect(incoming.data[0]).toMatchObject({
      id: 't1',
      direction: 'incoming',
      business: { id: 'b1', name: 'Biz', nameAr: 'بيز' },
      otherPartyPhoneMasked: '+20 10•••••111',
      status: 'REQUESTED',
      previousOwnerStays: true,
      completesAt: null,
      fromClaim: false,
    })
    const outgoing = await transfers.mine('owner-1')
    expect(outgoing.data[0]).toMatchObject({ direction: 'outgoing', otherPartyPhoneMasked: '+20 10•••••222' })
    expect(JSON.stringify([incoming, outgoing])).not.toMatch(/\+201011111111|\+201022222222/)
  })

  it('accept: REQUESTED to ACCEPTED, with completesAt = now + 72 h', async () => {
    const { transfers, state, audits } = setup()
    const res = await transfers.accept('new-1', 't1', NOW)
    expect(state.row.status).toBe('ACCEPTED')
    expect(state.row.acceptedAt).toEqual(NOW)
    expect(state.row.completesAt).toEqual(new Date('2027-01-13T10:00:00Z'))
    expect(audits[0]).toMatchObject({ action: 'transfer.accepted', actorId: 'new-1' })
    expect(res.data).toMatchObject({ status: 'ACCEPTED', completesAt: '2027-01-13T10:00:00.000Z' })
  })

  it('the cooling-off follows TRANSFER_COOLING_OFF_HOURS', async () => {
    const { transfers, state } = setup()
    process.env.TRANSFER_COOLING_OFF_HOURS = '0.5'
    try {
      await transfers.accept('new-1', 't1', NOW)
    } finally {
      delete process.env.TRANSFER_COOLING_OFF_HOURS
    }
    expect(state.row.completesAt).toEqual(new Date('2027-01-10T10:30:00Z'))
  })

  it.each(['owner-1', 'stranger'])('only the recipient accepts: %s gets 404 and nothing changes', async (who) => {
    const { transfers, state } = setup()
    await expect(transfers.accept(who, 't1')).rejects.toBeInstanceOf(NotFoundException)
    expect(state.row.status).toBe('REQUESTED')
  })

  it.each(['ACCEPTED', 'DISPUTED', 'COMPLETED', 'CANCELLED'])('accepting a %s transfer is 409 TRANSFER_CLOSED', async (status) => {
    const { transfers, state } = setup()
    state.row.status = status
    expect(await code(transfers.accept('new-1', 't1'))).toMatchObject({ code: 'TRANSFER_CLOSED' })
  })

  it('a second accept (a double tap) is refused, not applied twice', async () => {
    const { transfers, state } = setup()
    await transfers.accept('new-1', 't1', NOW)
    const first = state.row.completesAt
    expect(await code(transfers.accept('new-1', 't1', new Date(NOW.getTime() + 3_600_000)))).toMatchObject({ statusCode: 409 })
    expect(state.row.completesAt).toBe(first)
  })

  it.each([
    ['new-1', 'REQUESTED'],
    ['new-1', 'ACCEPTED'],
    ['owner-1', 'REQUESTED'],
    ['owner-1', 'ACCEPTED'],
  ])('%s objects to a %s transfer: DISPUTED with the reason', async (who, status) => {
    const { transfers, state, audits } = setup()
    state.row.status = status
    const res = await transfers.objectAsParty(who, 't1', 'Not agreed')
    expect(state.row).toMatchObject({ status: 'DISPUTED', reason: 'Not agreed' })
    expect(audits[0]).toMatchObject({ action: 'transfer.disputed', actorId: who })
    expect(res.data.status).toBe('DISPUTED')
  })

  it('a stranger can not object: 404', async () => {
    const { transfers, state } = setup()
    await expect(transfers.objectAsParty('stranger', 't1', 'x')).rejects.toBeInstanceOf(NotFoundException)
    expect(state.row.status).toBe('REQUESTED')
  })

  it.each(['DISPUTED', 'COMPLETED', 'CANCELLED'])('objecting to a %s transfer is 409', async (status) => {
    const { transfers, state } = setup()
    state.row.status = status
    expect(await code(transfers.objectAsParty('new-1', 't1', 'x'))).toMatchObject({ code: 'TRANSFER_CLOSED' })
  })
})

describe('Platform routes (P2.9)', () => {
  it('lists open transfers by default, oldest first, with masked phones and a cursor', async () => {
    const { platform, prisma, state } = setup()
    prisma.ownershipTransfer.findMany.mockResolvedValue([state.row, baseRow({ id: 't2' }), baseRow({ id: 't3' })])
    const page = await platform.list({ limit: 2, cursor: 't0' })
    expect(prisma.ownershipTransfer.findMany.mock.calls[0][0]).toMatchObject({
      where: { status: { in: ['REQUESTED', 'ACCEPTED', 'DISPUTED'] } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 3,
      cursor: { id: 't0' },
      skip: 1,
    })
    expect(page.data.map((r) => r.id)).toEqual(['t1', 't2'])
    expect(page.nextCursor).toBe('t2')
    expect(page.data[0]).toMatchObject({ from: { id: 'owner-1', phoneMasked: '+20 10•••••111' }, to: { id: 'new-1', phoneMasked: '+20 10•••••222' } })
    expect(JSON.stringify(page)).not.toMatch(/\+201011111111/)
  })

  it('filters by status', async () => {
    const { platform, prisma } = setup()
    await platform.list({ status: 'COMPLETED' as never })
    expect(prisma.ownershipTransfer.findMany.mock.calls[0][0].where).toEqual({ status: 'COMPLETED' })
  })

  it('detail: both parties, the claim link, and the audit history (last 50) of the business and the transfer', async () => {
    const { platform, prisma, state } = setup()
    state.row.claim = { id: 'c1', status: 'APPROVED' }
    state.row.claimId = 'c1'
    state.row.decidedBy = null
    prisma.auditEvent.findMany.mockResolvedValue([
      { id: 'a1', at: NOW, actorId: 'x', actorDomain: 'platform', action: 'transfer.disputed', reason: 'r', before: null, after: null },
    ])
    const res = await platform.get('t1')
    expect(prisma.auditEvent.findMany.mock.calls[0][0]).toMatchObject({
      where: { OR: [{ entityType: 'Business', entityId: 'b1' }, { entityType: 'OwnershipTransfer', entityId: 't1' }] },
      take: 50,
    })
    expect(res.data).toMatchObject({ claim: { id: 'c1', status: 'APPROVED' }, claimId: 'c1', history: [{ id: 'a1', action: 'transfer.disputed' }] })
    await expect(platform.get('nope')).rejects.toBeInstanceOf(NotFoundException)
  })

  it('opens a transfer on the Owner’s behalf (D7): REQUESTED against the current Owner, reason kept', async () => {
    const { platform, prisma, audits } = setup()
    await platform.create('officer-1', { businessId: 'b1', toPhone: '01022222222', reason: 'Owner asked by phone' })
    expect(prisma.ownershipTransfer.create.mock.calls[0][0].data).toMatchObject({
      businessId: 'b1',
      fromUserId: 'owner-1',
      toUserId: 'new-1',
      status: 'REQUESTED',
      previousOwnerStays: true,
      reason: 'Owner asked by phone',
    })
    expect(audits[0]).toMatchObject({ action: 'transfer.requested', actorId: 'officer-1', actorDomain: 'platform' })
  })

  it('a business without an Owner is claimed, not transferred: 409 NO_OWNER', async () => {
    const { platform, prisma } = setup()
    prisma.businessMembership.findFirst.mockResolvedValue(null)
    expect(await code(platform.create('officer-1', { businessId: 'b1', toPhone: '01022222222', reason: 'r' }))).toMatchObject({ statusCode: 409, code: 'NO_OWNER' })
    expect(prisma.ownershipTransfer.create).not.toHaveBeenCalled()
  })

  it('unknown business: 404; staff recipient: 422; open transfer: 409', async () => {
    const { platform, prisma } = setup()
    await expect(platform.create('o', { businessId: 'zzz', toPhone: '01022222222', reason: 'r' })).rejects.toBeInstanceOf(NotFoundException)
    expect(await code(platform.create('o', { businessId: 'b1', toPhone: '01033333333', reason: 'r' }))).toMatchObject({ code: 'RECIPIENT_NOT_FOUND' })
    prisma.ownershipTransfer.findFirst.mockResolvedValue({ id: 'open' })
    expect(await code(platform.create('o', { businessId: 'b1', toPhone: '01022222222', reason: 'r' }))).toMatchObject({ code: 'TRANSFER_OPEN' })
  })

  it('decide CANCEL: DISPUTED to CANCELLED with the reason and the officer', async () => {
    const { platform, state, audits } = setup()
    state.row.status = 'DISPUTED'
    await platform.decide('t1', 'officer-1', { outcome: 'CANCEL', reason: 'Owner objected, documents agree' })
    expect(state.row).toMatchObject({ status: 'CANCELLED', decidedById: 'officer-1', reason: 'Owner objected, documents agree' })
    expect(audits.map((a) => a.action)).toEqual(['transfer.cancelled'])
  })

  it.each(['REQUESTED', 'ACCEPTED', 'COMPLETED', 'CANCELLED'])('decide only works on DISPUTED: %s is 409', async (status) => {
    const { platform, state } = setup()
    state.row.status = status
    for (const outcome of ['COMPLETE', 'CANCEL'] as const) {
      // Deciding COMPLETE again on a completed transfer is the idempotent no-op, not an error.
      if (outcome === 'COMPLETE' && status === 'COMPLETED') continue
      expect(await code(platform.decide('t1', 'officer-1', { outcome, reason: 'r' }))).toMatchObject({ statusCode: 409 })
    }
    expect(state.row.status).toBe(status)
  })

  it('deciding COMPLETE again on a completed transfer is a no-op', async () => {
    const { platform, state, audits } = setup()
    state.row.status = 'COMPLETED'
    await platform.decide('t1', 'officer-1', { outcome: 'COMPLETE', reason: 'r' })
    expect(state.row.status).toBe('COMPLETED')
    expect(audits).toEqual([])
  })

  it('decide COMPLETE runs the completion (role swap) and records the decision', async () => {
    const { platform, state, audits, prisma } = setup()
    state.row.status = 'DISPUTED'
    // the Owner row the completion looks for, and the recipient joining
    prisma.businessMembership.findFirst.mockResolvedValue({ id: 'm-owner-1', userId: 'owner-1', role: 'OWNER', version: 1, businessId: 'b1' })
    prisma.businessMembership.updateMany = jest.fn(async () => ({ count: 1 }))
    prisma.businessMembership.findUnique = jest.fn(async () => null)
    prisma.membershipBranch = { deleteMany: jest.fn() }
    prisma.business.update = jest.fn()
    prisma.user.findUnique = jest.fn(async () => ({ role: 'PLACE_OWNER' }))
    prisma.businessMembership.create = jest.fn(async () => ({ id: 'm-new' }))
    prisma.business.findUnique = jest.fn(async () => ({ verification: 'VERIFIED' }))
    await platform.decide('t1', 'officer-1', { outcome: 'COMPLETE', reason: 'Documents verified' })
    expect(state.row).toMatchObject({ status: 'COMPLETED', decidedById: 'officer-1', reason: 'Documents verified' })
    expect(prisma.businessMembership.create.mock.calls[0][0].data).toMatchObject({ userId: 'new-1', role: 'OWNER', source: 'TRANSFER' })
    expect(audits.map((a) => a.action)).toEqual(
      expect.arrayContaining(['membership.role_changed', 'membership.created', 'transfer.completed', 'business.ownership_transferred']),
    )
  })

  it('cancel works on REQUESTED and ACCEPTED, not on DISPUTED (decide it) or a final one', async () => {
    for (const status of ['REQUESTED', 'ACCEPTED']) {
      const { platform, state } = setup()
      state.row.status = status
      await platform.cancel('t1', 'officer-1', 'Owner asked')
      expect(state.row).toMatchObject({ status: 'CANCELLED', reason: 'Owner asked' })
    }
    for (const status of ['DISPUTED', 'COMPLETED', 'CANCELLED']) {
      const { platform, state } = setup()
      state.row.status = status
      expect(await code(platform.cancel('t1', 'officer-1', 'r'))).toMatchObject({ statusCode: 409 })
    }
  })
})

describe('route guards', () => {
  const perm = (c: { prototype: object }, name: string) =>
    Reflect.getMetadata(PERMISSION_KEY, (c.prototype as any)[name]) ?? Reflect.getMetadata(PERMISSION_KEY, c)

  it('platform routes need transfers.decide', () => {
    for (const n of ['list', 'get', 'create', 'decide', 'cancel'])
      expect(perm(PlatformTransfersController, n)).toBe('transfers.decide')
  })
  it('the recipient routes need transfers.respond', () => {
    for (const n of ['mine', 'accept', 'object']) expect(perm(MeTransfersController, n)).toBe('transfers.respond')
  })
  it('the Owner routes are for business accounts (business.access), then ownership.transfer per business', () => {
    for (const n of ['create', 'cancel', 'object']) expect(perm(BusinessTransfersController, n)).toBe('business.access')
  })
})
