import 'reflect-metadata'
import { ConflictException, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { markVerified } from '../business/lifecycle'
import { joinBusiness, removeMembership, upgradeToPlaceOwner } from '../business/memberships'
import { cancelTransfer, completeTransfer, openTransfer } from './transfer-ops'

jest.mock('../business/lifecycle', () => ({
  ...jest.requireActual('../business/lifecycle'),
  markVerified: jest.fn(),
}))
jest.mock('../business/memberships', () => ({
  ...jest.requireActual('../business/memberships'),
  joinBusiness: jest.fn(),
  removeMembership: jest.fn(),
  lockBusiness: jest.fn(),
  upgradeToPlaceOwner: jest.fn(),
}))

const SYSTEM = { id: null, domain: 'system' } as const
const OFFICER = { id: 'officer-1', domain: 'platform' } as const

type M = { id: string; userId: string; businessId: string; role: string; status: string; version: number }

/** A small in-memory database: one transfer, the memberships of its business, and a call log. */
function world(over: { transfer?: Record<string, unknown>; members?: M[] } = {}) {
  const w = {
    transfer: {
      id: 't1',
      businessId: 'b1',
      status: 'ACCEPTED',
      fromUserId: 'owner-1',
      toUserId: 'new-1',
      previousOwnerStays: true,
      reason: null as string | null,
      version: 0,
      decidedById: null as string | null,
      ...over.transfer,
    },
    members:
      over.members ??
      ([{ id: 'm-owner', userId: 'owner-1', businessId: 'b1', role: 'OWNER', status: 'ACTIVE', version: 3 }] as M[]),
    log: [] as string[],
    audits: [] as any[],
    businessUpdates: [] as any[],
  }
  const tx: any = {
    ownershipTransfer: {
      findUnique: jest.fn(async () => ({ ...w.transfer })),
      findFirst: jest.fn(async () => null),
      create: jest.fn(),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (where.id !== w.transfer.id || !where.status.in.includes(w.transfer.status)) return { count: 0 }
        const { version, ...rest } = data
        Object.assign(w.transfer, rest, { version: w.transfer.version + (version?.increment ?? 0) })
        w.log.push(`transfer:${w.transfer.status}`)
        return { count: 1 }
      }),
    },
    businessMembership: {
      findFirst: jest.fn(async ({ where }: any) =>
        w.members.find((m) => m.businessId === where.businessId && m.role === where.role && m.status === where.status) ?? null,
      ),
      findUnique: jest.fn(async ({ where }: any) => {
        const k = where.businessId_userId
        return w.members.find((m) => m.businessId === k.businessId && m.userId === k.userId) ?? null
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const m = w.members.find((x) => x.id === where.id)
        if (!m || m.version !== where.version || (where.status && m.status !== where.status) || (where.role && m.role !== where.role))
          return { count: 0 }
        Object.assign(m, { ...data, version: m.version + 1 })
        w.log.push(`member:${m.id}:${m.role}`)
        return { count: 1 }
      }),
    },
    membershipBranch: { deleteMany: jest.fn() },
    business: { update: jest.fn(async (a: any) => void w.businessUpdates.push(a)) },
    auditEvent: { create: jest.fn(async ({ data }: any) => void w.audits.push(data)) },
  }
  return { w, tx }
}
const actions = (w: ReturnType<typeof world>['w']) => w.audits.map((a) => a.action)

beforeEach(() => {
  jest.clearAllMocks()
  ;(joinBusiness as jest.Mock).mockImplementation(async () => 'm-new')
  ;(removeMembership as jest.Mock).mockImplementation(async () => null)
})

describe('completeTransfer (P2.9)', () => {
  it('swaps the roles: the previous Owner becomes ADMIN, the recipient joins as OWNER (source TRANSFER)', async () => {
    const { w, tx } = world()
    expect(await completeTransfer(tx, 't1', { actor: SYSTEM })).toBe('COMPLETED')

    expect(w.transfer.status).toBe('COMPLETED')
    // The old Owner steps down first (the one-active-Owner index), with its version guard.
    expect(tx.businessMembership.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: 'm-owner', version: 3, status: 'ACTIVE', role: 'OWNER' },
      data: { role: 'ADMIN' },
    })
    expect(w.members[0].role).toBe('ADMIN')
    expect(removeMembership).not.toHaveBeenCalled()
    expect(joinBusiness).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ businessId: 'b1', userId: 'new-1', role: 'OWNER', source: 'TRANSFER', placeIds: [] }),
    )
    // Nobody is promoted on the way: the old Owner's row is changed once, the recipient is joined once.
    expect(upgradeToPlaceOwner).toHaveBeenCalledWith(tx, 'new-1', SYSTEM, expect.any(String))
    expect(markVerified).toHaveBeenCalledWith(tx, expect.objectContaining({ businessId: 'b1' }))
    expect(w.businessUpdates[0]).toMatchObject({ where: { id: 'b1' }, data: { version: { increment: 1 } } })
    expect(actions(w)).toEqual(['membership.role_changed', 'transfer.completed', 'business.ownership_transferred'])
    expect(w.audits.find((a) => a.action === 'business.ownership_transferred')).toMatchObject({
      entityType: 'Business',
      entityId: 'b1',
      before: { ownerUserId: 'owner-1' },
      after: { ownerUserId: 'new-1', previousOwnerStays: true, transferId: 't1' },
    })
    // The step-down happened before the recipient joined.
    expect(tx.businessMembership.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      (joinBusiness as jest.Mock).mock.invocationCallOrder[0],
    )
  })

  it('previousOwnerStays = false: the previous Owner is removed, and nobody is promoted', async () => {
    const { w, tx } = world({ transfer: { previousOwnerStays: false } })
    await completeTransfer(tx, 't1', { actor: SYSTEM })
    expect(removeMembership).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ id: 'm-owner', role: 'OWNER', businessId: 'b1' }),
      SYSTEM,
      expect.objectContaining({ promote: false }),
    )
    expect(tx.businessMembership.updateMany).not.toHaveBeenCalled()
    expect(joinBusiness).toHaveBeenCalledWith(tx, expect.objectContaining({ role: 'OWNER', source: 'TRANSFER' }))
    expect(w.transfer.status).toBe('COMPLETED')
  })

  it('a recipient who is already an active member has their role changed to OWNER (version guarded), not re-joined', async () => {
    const { w, tx } = world({
      members: [
        { id: 'm-owner', userId: 'owner-1', businessId: 'b1', role: 'OWNER', status: 'ACTIVE', version: 3 },
        { id: 'm-new', userId: 'new-1', businessId: 'b1', role: 'EDITOR', status: 'ACTIVE', version: 7 },
      ],
    })
    await completeTransfer(tx, 't1', { actor: SYSTEM })
    expect(joinBusiness).not.toHaveBeenCalled()
    expect(tx.businessMembership.updateMany.mock.calls[1][0]).toMatchObject({
      where: { id: 'm-new', version: 7, status: 'ACTIVE' },
      data: { role: 'OWNER', status: 'ACTIVE' },
    })
    expect(w.members.map((m) => [m.id, m.role])).toEqual([
      ['m-owner', 'ADMIN'],
      ['m-new', 'OWNER'],
    ])
    expect(tx.membershipBranch.deleteMany).toHaveBeenCalledWith({ where: { membershipId: 'm-new' } })
    expect(w.audits.filter((a) => a.action === 'membership.role_changed')).toHaveLength(2)
  })

  it('a previously removed recipient joins again through joinBusiness', async () => {
    const { tx } = world({
      members: [
        { id: 'm-owner', userId: 'owner-1', businessId: 'b1', role: 'OWNER', status: 'ACTIVE', version: 3 },
        { id: 'm-new', userId: 'new-1', businessId: 'b1', role: 'STAFF', status: 'REMOVED', version: 7 },
      ],
    })
    await completeTransfer(tx, 't1', { actor: SYSTEM })
    expect(joinBusiness).toHaveBeenCalledWith(tx, expect.objectContaining({ userId: 'new-1', role: 'OWNER' }))
  })

  it('upgrades the recipient to PLACE_OWNER (the helper only touches a plain USER)', async () => {
    const { tx } = world()
    await completeTransfer(tx, 't1', { actor: OFFICER, decidedById: 'officer-1' })
    expect(upgradeToPlaceOwner).toHaveBeenCalledTimes(1)
    expect((upgradeToPlaceOwner as jest.Mock).mock.calls[0].slice(1, 3)).toEqual(['new-1', OFFICER])
  })

  it('the Owner changed while ACCEPTED: the transfer becomes DISPUTED with a reason; nothing else changes', async () => {
    const { w, tx } = world({
      members: [{ id: 'm-other', userId: 'someone-else', businessId: 'b1', role: 'OWNER', status: 'ACTIVE', version: 0 }],
    })
    expect(await completeTransfer(tx, 't1', { actor: SYSTEM })).toBe('DISPUTED')
    expect(w.transfer.status).toBe('DISPUTED')
    expect(w.transfer.reason).toMatch(/Owner changed/)
    expect(joinBusiness).not.toHaveBeenCalled()
    expect(removeMembership).not.toHaveBeenCalled()
    expect(tx.businessMembership.updateMany).not.toHaveBeenCalled()
    expect(upgradeToPlaceOwner).not.toHaveBeenCalled()
    expect(actions(w)).toEqual(['transfer.disputed'])
  })

  it('the Owner left entirely while ACCEPTED: also DISPUTED', async () => {
    const { w, tx } = world({ members: [] })
    expect(await completeTransfer(tx, 't1', { actor: SYSTEM })).toBe('DISPUTED')
    expect(w.transfer.status).toBe('DISPUTED')
  })

  it('an admin completing a DISPUTED transfer whose Owner changed gets 409 OWNER_CHANGED', async () => {
    const { w, tx } = world({
      transfer: { status: 'DISPUTED' },
      members: [{ id: 'm-other', userId: 'someone-else', businessId: 'b1', role: 'OWNER', status: 'ACTIVE', version: 0 }],
    })
    const err = await completeTransfer(tx, 't1', { actor: OFFICER, reason: 'ok' }).catch((e) => e)
    expect(err).toBeInstanceOf(ConflictException)
    expect(err.getResponse()).toMatchObject({ code: 'OWNER_CHANGED' })
    expect(w.transfer.status).toBe('DISPUTED')
  })

  it('a DISPUTED transfer decided by the admin completes, recording who and why', async () => {
    const { w, tx } = world({ transfer: { status: 'DISPUTED' } })
    expect(await completeTransfer(tx, 't1', { actor: OFFICER, reason: 'Documents seen', decidedById: 'officer-1' })).toBe('COMPLETED')
    expect(w.transfer).toMatchObject({ status: 'COMPLETED', decidedById: 'officer-1', reason: 'Documents seen' })
    expect(w.audits.find((a) => a.action === 'transfer.completed')).toMatchObject({ reason: 'Documents seen', actorId: 'officer-1' })
  })

  it('a transfer for an absent Owner (no fromUser) completes when the business still has no Owner', async () => {
    const { w, tx } = world({ transfer: { status: 'DISPUTED', fromUserId: null }, members: [] })
    expect(await completeTransfer(tx, 't1', { actor: OFFICER, reason: 'r' })).toBe('COMPLETED')
    expect(joinBusiness).toHaveBeenCalledWith(tx, expect.objectContaining({ userId: 'new-1', role: 'OWNER' }))
    expect(w.transfer.status).toBe('COMPLETED')
  })

  it('is idempotent: completing twice changes nothing the second time', async () => {
    const { w, tx } = world()
    expect(await completeTransfer(tx, 't1', { actor: SYSTEM })).toBe('COMPLETED')
    const audited = w.audits.length
    expect(await completeTransfer(tx, 't1', { actor: SYSTEM })).toBe('ALREADY_COMPLETED')
    expect(w.audits).toHaveLength(audited)
    expect(joinBusiness).toHaveBeenCalledTimes(1)
    expect(upgradeToPlaceOwner).toHaveBeenCalledTimes(1)
    expect(w.businessUpdates).toHaveLength(1)
  })

  it('two completions interleaving (no lock in this fake): the guarded update lets exactly one win', async () => {
    const { w, tx } = world()
    const results = await Promise.allSettled([
      completeTransfer(tx, 't1', { actor: SYSTEM }),
      completeTransfer(tx, 't1', { actor: OFFICER, reason: 'r' }),
    ])
    expect(results.filter((r) => r.status === 'fulfilled' && r.value === 'COMPLETED')).toHaveLength(1)
    const lost = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(lost.reason.getResponse()).toMatchObject({ code: 'TRANSFER_CHANGED' })
    expect(joinBusiness).toHaveBeenCalledTimes(1)
    expect(w.audits.filter((a) => a.action === 'transfer.completed')).toHaveLength(1)
  })

  it('a guarded update that loses the race is a 409 TRANSFER_CHANGED, not a second win', async () => {
    const { w, tx } = world()
    tx.ownershipTransfer.updateMany.mockResolvedValueOnce({ count: 0 })
    const err = await completeTransfer(tx, 't1', { actor: SYSTEM }).catch((e) => e)
    expect(err.getResponse()).toMatchObject({ code: 'TRANSFER_CHANGED' })
    expect(joinBusiness).not.toHaveBeenCalled()
    expect(w.audits).toEqual([])
  })

  it("a membership changed under us (version moved) is a 409 TRANSFER_CHANGED", async () => {
    const { w, tx } = world()
    const find = tx.businessMembership.findFirst
    find.mockImplementationOnce(async () => ({ ...w.members[0], version: 99 }))
    const err = await completeTransfer(tx, 't1', { actor: SYSTEM }).catch((e) => e)
    expect(err.getResponse()).toMatchObject({ code: 'TRANSFER_CHANGED' })
    expect(joinBusiness).not.toHaveBeenCalled()
  })

  it.each(['REQUESTED', 'CANCELLED'])('refuses a %s transfer with 409 TRANSFER_CLOSED', async (status) => {
    const { w, tx } = world({ transfer: { status } })
    const err = await completeTransfer(tx, 't1', { actor: SYSTEM }).catch((e) => e)
    expect(err.getResponse()).toMatchObject({ code: 'TRANSFER_CLOSED' })
    expect(w.transfer.status).toBe(status)
    expect(joinBusiness).not.toHaveBeenCalled()
  })

  it('requireStatus: the job only completes ACCEPTED, the admin only DISPUTED', async () => {
    const a = world({ transfer: { status: 'DISPUTED' } })
    const e1 = await completeTransfer(a.tx, 't1', { actor: SYSTEM, requireStatus: ['ACCEPTED'] }).catch((e) => e)
    expect(e1.getResponse()).toMatchObject({ code: 'TRANSFER_CLOSED' })
    const b = world({ transfer: { status: 'ACCEPTED' } })
    const e2 = await completeTransfer(b.tx, 't1', { actor: OFFICER, requireStatus: ['DISPUTED'] }).catch((e) => e)
    expect(e2.getResponse()).toMatchObject({ code: 'TRANSFER_CLOSED' })
  })

  it('404 for an unknown transfer', async () => {
    const { tx } = world()
    tx.ownershipTransfer.findUnique.mockResolvedValue(null)
    await expect(completeTransfer(tx, 'nope', { actor: SYSTEM })).rejects.toBeInstanceOf(NotFoundException)
  })
})

describe('cancelTransfer', () => {
  it.each([
    ['cancel', 'REQUESTED', true],
    ['cancel', 'ACCEPTED', false],
    ['expire', 'REQUESTED', true],
    ['expire', 'ACCEPTED', false],
    ['platformCancel', 'REQUESTED', true],
    ['platformCancel', 'ACCEPTED', true],
    ['platformCancel', 'DISPUTED', true],
    ['platformCancel', 'COMPLETED', false],
    ['platformCancel', 'CANCELLED', false],
  ] as const)('%s from %s: %s', async (action, status, ok) => {
    const { w, tx } = world({ transfer: { status } })
    const run = cancelTransfer(tx, 't1', action, { actor: OFFICER, reason: 'why' })
    if (ok) {
      await run
      expect(w.transfer).toMatchObject({ status: 'CANCELLED', reason: 'why' })
      expect(actions(w)).toEqual(['transfer.cancelled'])
    } else {
      await expect(run).rejects.toMatchObject({ response: { code: 'TRANSFER_CLOSED' } })
      expect(w.transfer.status).toBe(status)
    }
  })

  it('never touches memberships', async () => {
    const { tx } = world({ transfer: { status: 'ACCEPTED' } })
    await cancelTransfer(tx, 't1', 'platformCancel', { actor: OFFICER, reason: 'r' })
    expect(tx.businessMembership.updateMany).not.toHaveBeenCalled()
    expect(joinBusiness).not.toHaveBeenCalled()
  })
})

describe('openTransfer', () => {
  const args = {
    businessId: 'b1',
    fromUserId: 'owner-1',
    toUserId: 'new-1',
    status: 'REQUESTED' as const,
    previousOwnerStays: true,
    actor: OFFICER,
  }

  it('refuses with 409 TRANSFER_OPEN when the business has an open transfer', async () => {
    const { tx } = world()
    tx.ownershipTransfer.findFirst.mockResolvedValue({ id: 'other' })
    const err = await openTransfer(tx, args).catch((e) => e)
    expect(err.getResponse()).toMatchObject({ code: 'TRANSFER_OPEN' })
    expect(tx.ownershipTransfer.create).not.toHaveBeenCalled()
    expect(tx.ownershipTransfer.findFirst.mock.calls[0][0].where.status.in).toEqual(['REQUESTED', 'ACCEPTED', 'DISPUTED'])
  })

  it('maps the one-open index (P2002) to the same 409', async () => {
    const { tx } = world()
    tx.ownershipTransfer.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }),
    )
    const err = await openTransfer(tx, args).catch((e) => e)
    expect(err.getResponse()).toMatchObject({ code: 'TRANSFER_OPEN' })
  })

  it('creates it and audits it', async () => {
    const { w, tx } = world()
    tx.ownershipTransfer.create.mockResolvedValue({ id: 't9' })
    expect(await openTransfer(tx, { ...args, reason: 'asked by phone' })).toBe('t9')
    expect(tx.ownershipTransfer.create.mock.calls[0][0].data).toMatchObject({ status: 'REQUESTED', fromUserId: 'owner-1', claimId: null })
    expect(w.audits[0]).toMatchObject({ action: 'transfer.requested', entityId: 't9', reason: 'asked by phone' })
  })
})
