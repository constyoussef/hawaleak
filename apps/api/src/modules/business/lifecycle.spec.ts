import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { BranchStatus, BusinessStatus } from '@prisma/client'
import type { Actor } from './memberships'
import {
  canMoveBranch,
  canMoveBusiness,
  changeBranchStatus,
  markVerified,
  type Mover,
  resolveReopensAt,
  transitionBusiness,
} from './lifecycle'

const S = BusinessStatus
const B = BranchStatus
const STATUSES = Object.values(S)
const MOVERS: Mover[] = ['platform', 'owner', 'system']

describe('business lifecycle (P2.2)', () => {
  describe('canMoveBusiness', () => {
    const allowed: [BusinessStatus, BusinessStatus, Mover[]][] = [
      [S.DRAFT, S.ACTIVE, ['platform']],
      [S.ACTIVE, S.SUSPENDED, ['platform']],
      [S.SUSPENDED, S.ACTIVE, ['platform']],
      [S.ACTIVE, S.ARCHIVED, ['owner', 'platform']],
      [S.SUSPENDED, S.ARCHIVED, ['platform']],
      [S.DRAFT, S.ARCHIVED, ['owner', 'platform', 'system']],
      [S.ARCHIVED, S.ACTIVE, ['platform']],
    ]

    it('allows exactly the table, for exactly the listed movers', () => {
      for (const from of STATUSES)
        for (const to of STATUSES)
          for (const by of MOVERS) {
            const row = allowed.find(([f, t]) => f === from && t === to)
            expect([from, to, by, canMoveBusiness(from, to, by)]).toEqual([
              from,
              to,
              by,
              !!row && row[2].includes(by),
            ])
          }
    })

    it("an owner can't archive their way out of a suspension", () => {
      expect(canMoveBusiness(S.SUSPENDED, S.ARCHIVED, 'owner')).toBe(false)
    })
  })

  describe('canMoveBranch', () => {
    const allowed = [
      [B.ACTIVE, B.TEMPORARILY_CLOSED],
      [B.TEMPORARILY_CLOSED, B.ACTIVE],
      [B.TEMPORARILY_CLOSED, B.TEMPORARILY_CLOSED],
      [B.ACTIVE, B.INACTIVE],
      [B.TEMPORARILY_CLOSED, B.INACTIVE],
      [B.INACTIVE, B.ACTIVE],
      [B.DRAFT, B.ACTIVE],
    ]
    it('allows exactly the table', () => {
      for (const from of Object.values(B))
        for (const to of Object.values(B))
          expect([from, to, canMoveBranch(from, to)]).toEqual([
            from,
            to,
            allowed.some(([f, t]) => f === from && t === to),
          ])
    })
  })

  describe('resolveReopensAt', () => {
    const now = new Date('2026-12-10T00:00:00Z')
    const day = 86_400_000
    const iso = (days: number) => new Date(now.getTime() + days * day).toISOString()
    it('needs a future date, at most 180 days ahead, for a temporary closure', () => {
      expect(() => resolveReopensAt(B.TEMPORARILY_CLOSED, undefined, now)).toThrow(BadRequestException)
      expect(() => resolveReopensAt(B.TEMPORARILY_CLOSED, iso(-1), now)).toThrow('future')
      expect(() => resolveReopensAt(B.TEMPORARILY_CLOSED, iso(181), now)).toThrow('180')
      expect(resolveReopensAt(B.TEMPORARILY_CLOSED, iso(180), now)).toEqual(new Date(iso(180)))
    })
    it('drops it for every other status', () => {
      expect(resolveReopensAt(B.ACTIVE, iso(5), now)).toBeNull()
      expect(resolveReopensAt(B.INACTIVE, undefined, now)).toBeNull()
    })
  })

  describe('transitionBusiness', () => {
    const tx = {
      business: { findUnique: jest.fn(), update: jest.fn() },
      auditEvent: { create: jest.fn() },
      $executeRaw: jest.fn(),
    }
    const platform: Actor = { id: 'admin', domain: 'platform' }
    const owner: Actor = { id: 'me', domain: 'business' }
    const system: Actor = { id: null, domain: 'system' }
    const base = { status: S.ACTIVE, hiddenAt: null, hiddenBy: null, suspendedFrom: null, version: 4 }
    const current = (over = {}) => tx.business.findUnique.mockResolvedValue({ ...base, ...over })
    const audits = () => tx.auditEvent.create.mock.calls.map((c) => c[0].data)
    const run = (change: Parameters<typeof transitionBusiness>[1]['change'], actor = platform, reason?: string, version = 4) =>
      transitionBusiness(tx as never, { businessId: 'b1', version, change, actor, reason })
    const written = () => tx.business.update.mock.calls[0][0].data

    beforeEach(() => {
      jest.clearAllMocks()
      current()
      tx.business.update.mockImplementation(({ data }) => Promise.resolve({ ...base, ...data, version: undefined }))
    })

    it('locks the row, checks the version, bumps it and writes exactly one audit event', async () => {
      await run({ kind: 'status', to: S.SUSPENDED }, platform, '  Fraud reports  ')
      expect((tx.$executeRaw.mock.calls[0][0] as string[]).join('?')).toMatch(/FROM "Business" WHERE id = \? FOR UPDATE/)
      expect(written()).toMatchObject({ status: S.SUSPENDED, suspendedFrom: S.ACTIVE, version: { increment: 1 } })
      expect(audits()).toEqual([
        expect.objectContaining({
          actorId: 'admin',
          actorDomain: 'platform',
          action: 'business.suspended',
          entityType: 'Business',
          entityId: 'b1',
          reason: 'Fraud reports',
          before: expect.objectContaining({ status: S.ACTIVE, suspendedFrom: null }),
          after: expect.objectContaining({ status: S.SUSPENDED, suspendedFrom: S.ACTIVE }),
        }),
      ])
    })

    it('404s for an unknown business', async () => {
      tx.business.findUnique.mockResolvedValue(null)
      await expect(run({ kind: 'hide' })).rejects.toBeInstanceOf(NotFoundException)
    })

    it('409s on a stale version, writing nothing', async () => {
      await expect(run({ kind: 'status', to: S.SUSPENDED }, platform, 'abuse', 3)).rejects.toThrow(
        new ConflictException('This business changed since you loaded it'),
      )
      expect(tx.business.update).not.toHaveBeenCalled()
      expect(tx.auditEvent.create).not.toHaveBeenCalled()
    })

    describe('every status transition, by every actor', () => {
      const actors: Record<Mover, Actor> = { platform, owner, system }
      for (const from of STATUSES)
        for (const to of STATUSES)
          for (const by of MOVERS) {
            it(`${from} -> ${to} by ${by}`, async () => {
              current({ status: from, suspendedFrom: from === S.SUSPENDED ? S.ACTIVE : null })
              const ok = canMoveBusiness(from, to, by)
              const p = run({ kind: 'status', to }, actors[by], 'a valid reason')
              if (!ok) {
                await expect(p).rejects.toBeInstanceOf(ConflictException)
                await expect(p).rejects.toThrow(`${from} to ${to}`)
                expect(tx.business.update).not.toHaveBeenCalled()
                expect(audits()).toHaveLength(0)
              } else {
                await expect(p).resolves.toBeUndefined()
                expect(tx.business.update).toHaveBeenCalledTimes(1)
                expect(audits()).toHaveLength(1)
              }
            })
          }
    })

    it('suspend then lift restores suspendedFrom and clears it', async () => {
      await run({ kind: 'status', to: S.SUSPENDED }, platform, 'abuse')
      expect(written().suspendedFrom).toBe(S.ACTIVE)
      jest.clearAllMocks()
      current({ status: S.SUSPENDED, suspendedFrom: S.ACTIVE })
      await run({ kind: 'status', to: S.ACTIVE })
      expect(written()).toMatchObject({ status: S.ACTIVE, suspendedFrom: null })
      expect(audits()[0].action).toBe('business.suspension_lifted')
    })

    it('a lift only goes back to suspendedFrom', async () => {
      current({ status: S.SUSPENDED, suspendedFrom: S.DRAFT })
      await expect(run({ kind: 'status', to: S.ACTIVE })).rejects.toBeInstanceOf(ConflictException)
    })

    it('archive sets archivedAt, restore clears it', async () => {
      await run({ kind: 'status', to: S.ARCHIVED }, owner)
      expect(written().archivedAt).toBeInstanceOf(Date)
      expect(audits()[0]).toMatchObject({ action: 'business.archived', actorDomain: 'business', reason: null })
      jest.clearAllMocks()
      current({ status: S.ARCHIVED })
      await run({ kind: 'status', to: S.ACTIVE })
      expect(written().archivedAt).toBeNull()
      expect(audits()[0].action).toBe('business.restored')
    })

    it.each([
      ['suspend', { kind: 'status', to: S.SUSPENDED }],
      ['archive', { kind: 'status', to: S.ARCHIVED }],
      ['hide', { kind: 'hide' }],
    ] as const)('a platform %s needs a reason of 3+ characters', async (_n, change) => {
      await expect(run(change, platform)).rejects.toBeInstanceOf(BadRequestException)
      await expect(run(change, platform, '  ab ')).rejects.toBeInstanceOf(BadRequestException)
      expect(tx.business.update).not.toHaveBeenCalled()
      await expect(run(change, platform, 'abc')).resolves.toBeUndefined()
    })

    it('an owner archive, and a lift, restore or unhide, need no reason', async () => {
      await expect(run({ kind: 'status', to: S.ARCHIVED }, owner)).resolves.toBeUndefined()
      current({ status: S.ARCHIVED })
      await expect(run({ kind: 'status', to: S.ACTIVE })).resolves.toBeUndefined()
      current({ status: S.SUSPENDED, suspendedFrom: S.ACTIVE })
      await expect(run({ kind: 'status', to: S.ACTIVE })).resolves.toBeUndefined()
      current({ hiddenAt: new Date(), hiddenBy: 'platform' })
      await expect(run({ kind: 'unhide' })).resolves.toBeUndefined()
    })

    describe('hiding', () => {
      const hidden = (by: string) => ({ hiddenAt: new Date(), hiddenBy: by })

      it('an owner hide sets hiddenAt and hiddenBy=owner, audited', async () => {
        await run({ kind: 'hide' }, owner)
        expect(written()).toMatchObject({ hiddenBy: 'owner', version: { increment: 1 } })
        expect(written().hiddenAt).toBeInstanceOf(Date)
        expect(written().status).toBeUndefined()
        expect(audits()).toHaveLength(1)
        expect(audits()[0].action).toBe('business.hidden')
      })

      it('an owner can unhide their own hide', async () => {
        current(hidden('owner'))
        await run({ kind: 'unhide' }, owner)
        expect(written()).toMatchObject({ hiddenAt: null, hiddenBy: null })
        expect(audits()[0].action).toBe('business.unhidden')
      })

      it("an owner can't hide over, or unhide, a platform hide", async () => {
        current(hidden('platform'))
        await expect(run({ kind: 'hide' }, owner)).rejects.toThrow('Hidden by Hawaleak; contact support')
        await expect(run({ kind: 'unhide' }, owner)).rejects.toThrow('Hidden by Hawaleak; contact support')
        expect(tx.business.update).not.toHaveBeenCalled()
      })

      it('a platform hide overrides an owner hide', async () => {
        current(hidden('owner'))
        await run({ kind: 'hide' }, platform, 'moderation hold')
        expect(written()).toMatchObject({ hiddenBy: 'platform' })
        expect(audits()[0].reason).toBe('moderation hold')
      })

      it('a platform unhide clears either', async () => {
        for (const by of ['owner', 'platform']) {
          jest.clearAllMocks()
          current(hidden(by))
          await run({ kind: 'unhide' }, platform)
          expect(written()).toMatchObject({ hiddenAt: null, hiddenBy: null })
        }
      })

      it('refuses double hides and unhiding a visible business', async () => {
        current(hidden('owner'))
        await expect(run({ kind: 'hide' }, owner)).rejects.toThrow('already hidden')
        current(hidden('platform'))
        await expect(run({ kind: 'hide' }, platform, 'again')).rejects.toThrow('already hidden')
        current()
        await expect(run({ kind: 'unhide' }, platform)).rejects.toThrow('not hidden')
      })

      it('nothing about hiding changes on an archived business', async () => {
        current({ status: S.ARCHIVED })
        await expect(run({ kind: 'hide' }, owner)).rejects.toThrow('archived')
        await expect(run({ kind: 'unhide' }, platform)).rejects.toThrow('archived')
        expect(tx.business.update).not.toHaveBeenCalled()
      })
    })
  })

  describe('changeBranchStatus', () => {
    const tx = {
      business: { findUnique: jest.fn() },
      place: { findUnique: jest.fn(), update: jest.fn() },
      auditEvent: { create: jest.fn() },
      $executeRaw: jest.fn(),
    }
    const actor: Actor = { id: 'me', domain: 'business' }
    const run = (to: BranchStatus, reopensAt: Date | null = null) =>
      changeBranchStatus(tx as never, { businessId: 'b1', placeId: 'p1', to, reopensAt, actor })

    beforeEach(() => {
      jest.clearAllMocks()
      tx.business.findUnique.mockResolvedValue({ status: S.ACTIVE })
      tx.place.findUnique.mockResolvedValue({ businessId: 'b1', branchStatus: B.ACTIVE, reopensAt: null })
    })

    it('locks business and place, updates and audits once', async () => {
      const at = new Date('2027-01-01')
      await run(B.TEMPORARILY_CLOSED, at)
      expect(tx.$executeRaw).toHaveBeenCalledTimes(2)
      expect(tx.place.update).toHaveBeenCalledWith({
        where: { id: 'p1' },
        data: { branchStatus: B.TEMPORARILY_CLOSED, reopensAt: at },
      })
      expect(tx.auditEvent.create).toHaveBeenCalledTimes(1)
      expect(tx.auditEvent.create.mock.calls[0][0].data).toMatchObject({
        action: 'branch.status_changed',
        entityType: 'Place',
        entityId: 'p1',
        actorDomain: 'business',
        before: { branchStatus: B.ACTIVE, reopensAt: null },
        after: { branchStatus: B.TEMPORARILY_CLOSED, reopensAt: at },
      })
    })

    it('an owner cannot take a draft business live; the platform can (P2.6)', async () => {
      tx.business.findUnique.mockResolvedValue({ status: S.DRAFT })
      tx.place.findUnique.mockResolvedValue({ businessId: 'b1', branchStatus: B.DRAFT, reopensAt: null })
      await expect(run(B.ACTIVE)).rejects.toThrow('draft awaiting approval')
      expect(tx.place.update).not.toHaveBeenCalled()
      await changeBranchStatus(tx as never, {
        businessId: 'b1',
        placeId: 'p1',
        to: B.ACTIVE,
        actor: { id: 'admin', domain: 'platform' },
      })
      expect(tx.place.update).toHaveBeenCalledTimes(1)
    })

    it('clears reopensAt for other statuses', async () => {
      tx.place.findUnique.mockResolvedValue({ businessId: 'b1', branchStatus: B.TEMPORARILY_CLOSED, reopensAt: new Date() })
      await run(B.ACTIVE, new Date())
      expect(tx.place.update.mock.calls[0][0].data).toEqual({ branchStatus: B.ACTIVE, reopensAt: null })
    })

    it('404s for a place of another business, or none', async () => {
      tx.place.findUnique.mockResolvedValue({ businessId: 'other', branchStatus: B.ACTIVE, reopensAt: null })
      await expect(run(B.INACTIVE)).rejects.toBeInstanceOf(NotFoundException)
      tx.place.findUnique.mockResolvedValue(null)
      await expect(run(B.INACTIVE)).rejects.toBeInstanceOf(NotFoundException)
    })

    it('409s on a transition outside the table and on an archived business', async () => {
      await expect(run(B.ACTIVE)).rejects.toThrow('ACTIVE to ACTIVE')
      tx.business.findUnique.mockResolvedValue({ status: S.ARCHIVED })
      await expect(run(B.INACTIVE)).rejects.toThrow('archived')
      expect(tx.place.update).not.toHaveBeenCalled()
      expect(tx.auditEvent.create).not.toHaveBeenCalled()
    })
  })

  describe('markVerified', () => {
    const tx = {
      business: { findUnique: jest.fn(), update: jest.fn() },
      auditEvent: { create: jest.fn() },
    }
    const actor: Actor = { id: 'u1', domain: 'business' }
    const run = () => markVerified(tx as never, { businessId: 'b1', actor, reason: ' Claim card ' })
    beforeEach(() => jest.clearAllMocks())

    it.each(['UNVERIFIED', 'PENDING', 'REJECTED'])('verifies a %s business, bumps the version and audits', async (v) => {
      tx.business.findUnique.mockResolvedValue({ verification: v })
      await run()
      expect(tx.business.update).toHaveBeenCalledWith({
        where: { id: 'b1' },
        data: { verification: 'VERIFIED', verifiedAt: expect.any(Date), version: { increment: 1 } },
      })
      expect(tx.auditEvent.create).toHaveBeenCalledTimes(1)
      expect(tx.auditEvent.create.mock.calls[0][0].data).toMatchObject({
        actorId: 'u1',
        actorDomain: 'business',
        action: 'business.verified',
        entityType: 'Business',
        entityId: 'b1',
        before: { verification: v },
        after: { verification: 'VERIFIED' },
        reason: 'Claim card',
      })
    })

    it('does nothing when already VERIFIED', async () => {
      tx.business.findUnique.mockResolvedValue({ verification: 'VERIFIED' })
      await run()
      expect(tx.business.update).not.toHaveBeenCalled()
      expect(tx.auditEvent.create).not.toHaveBeenCalled()
    })

    it('404s for a missing business', async () => {
      tx.business.findUnique.mockResolvedValue(null)
      await expect(run()).rejects.toBeInstanceOf(NotFoundException)
    })
  })
})
