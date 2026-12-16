import 'reflect-metadata'
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { PrismaService } from '../../prisma.service'
import { PERMISSION_KEY } from '../auth/permission.decorator'
import { BusinessAccess } from './business-access.service'
import { BusinessesController } from './businesses.controller'
import { BusinessesService } from './businesses.service'
import { BranchStatusDto, OptionalReasonDto, RequiredReasonDto } from './dto/business.dto'
import { PlatformBusinessesController } from './platform-businesses.controller'
import { PlatformBusinessesService } from './platform-businesses.service'

const day = 86_400_000
const future = (days: number) => new Date(Date.now() + days * day).toISOString()

describe('business lifecycle routes (P2.2)', () => {
  const prisma = {
    business: { findUnique: jest.fn(), findUniqueOrThrow: jest.fn(), update: jest.fn() },
    businessMembership: { findUnique: jest.fn(), findMany: jest.fn() },
    place: { findUnique: jest.fn(), update: jest.fn() },
    auditEvent: { create: jest.fn(), findMany: jest.fn() },
    claimRequest: { findMany: jest.fn() },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
  }
  const audits = () => prisma.auditEvent.create.mock.calls.map((c) => c[0].data)
  let owner: BusinessesService
  let platform: PlatformBusinessesService
  let access: BusinessAccess

  const iAm = (role: string, bizStatus = 'ACTIVE', placeIds: string[] = []) =>
    prisma.businessMembership.findUnique.mockResolvedValue({
      id: 'm-me',
      businessId: 'b1',
      userId: 'me',
      role,
      status: 'ACTIVE',
      version: 0,
      branches: placeIds.map((placeId) => ({ placeId })),
      business: { status: bizStatus },
    })
  /** The business row as the lifecycle helper and `detail` read it. */
  const bizRow = (over = {}) => ({
    status: 'ACTIVE',
    hiddenAt: null,
    hiddenBy: null,
    suspendedFrom: null,
    version: 2,
    ...over,
  })

  beforeEach(async () => {
    jest.clearAllMocks()
    prisma.$transaction.mockImplementation((fn) => fn(prisma))
    prisma.business.findUnique.mockResolvedValue(bizRow())
    prisma.business.update.mockImplementation(({ data }) => Promise.resolve({ ...bizRow(), ...data }))
    prisma.business.findUniqueOrThrow.mockResolvedValue({
      id: 'b1',
      name: 'Biz',
      nameAr: null,
      status: 'ACTIVE',
      verification: 'UNVERIFIED',
      hiddenAt: null,
      hiddenBy: null,
      version: 3,
      primaryCategoryId: 'c1',
      places: [{ id: 'p1', name: 'P1', nameAr: null, branchStatus: 'ACTIVE', reopensAt: null }],
    })
    prisma.place.findUnique.mockResolvedValue({ businessId: 'b1', branchStatus: 'ACTIVE', reopensAt: null })
    prisma.auditEvent.findMany.mockResolvedValue([])
    prisma.claimRequest.findMany.mockResolvedValue([])
    const moduleRef = await Test.createTestingModule({
      providers: [BusinessesService, PlatformBusinessesService, BusinessAccess, { provide: PrismaService, useValue: prisma }],
    }).compile()
    owner = moduleRef.get(BusinessesService)
    platform = moduleRef.get(PlatformBusinessesService)
    access = moduleRef.get(BusinessAccess)
  })

  describe('BusinessAccess on an archived business', () => {
    it('allows viewing, refuses everything else with a 403, and still 404s non-members', async () => {
      iAm('OWNER', 'ARCHIVED')
      await expect(access.require('me', 'b1', 'business.view')).resolves.toMatchObject({ role: 'OWNER' })
      for (const p of ['business.edit', 'branch.edit', 'business.hide', 'members.manage'] as const)
        await expect(access.require('me', 'b1', p)).rejects.toThrow(new ForbiddenException('This business is archived'))
      prisma.place.findUnique.mockResolvedValue({ businessId: 'b1' })
      await expect(access.requirePlace('me', 'p1', 'business.view')).resolves.toBeDefined()
      await expect(access.requirePlace('me', 'p1', 'branch.edit')).rejects.toBeInstanceOf(ForbiddenException)
      prisma.businessMembership.findUnique.mockResolvedValue(null)
      await expect(access.require('me', 'b1', 'business.edit')).rejects.toBeInstanceOf(NotFoundException)
      await expect(access.requirePlace('me', 'p1', 'branch.edit')).rejects.toBeInstanceOf(NotFoundException)
    })

    it('a member who lacks the permission anyway still gets the 404', async () => {
      iAm('VIEWER', 'ARCHIVED')
      await expect(access.require('me', 'b1', 'business.edit')).rejects.toBeInstanceOf(NotFoundException)
    })

    it('placeFilter skips archived businesses for everything but viewing', async () => {
      prisma.businessMembership.findMany.mockResolvedValue([
        { businessId: 'b1', role: 'OWNER', status: 'ACTIVE', branches: [], business: { status: 'ARCHIVED' } },
        { businessId: 'b2', role: 'OWNER', status: 'ACTIVE', branches: [], business: { status: 'ACTIVE' } },
      ])
      expect(await access.placeFilter('me', 'branch.edit')).toEqual({ OR: [{ businessId: 'b2' }] })
      expect(await access.placeFilter('me', 'business.view')).toEqual({ OR: [{ businessId: 'b1' }, { businessId: 'b2' }] })
    })
  })

  describe('owner routes', () => {
    it('hide: Owner only, bumps the version, audits as a business actor, returns the detail', async () => {
      iAm('OWNER')
      const res = await owner.hide('b1', 'me', { version: 2 })
      expect(prisma.business.update.mock.calls[0][0].data).toMatchObject({ hiddenBy: 'owner', version: { increment: 1 } })
      expect(audits()).toEqual([expect.objectContaining({ action: 'business.hidden', actorDomain: 'business', actorId: 'me' })])
      expect(res.data).toMatchObject({
        id: 'b1',
        status: 'ACTIVE',
        verification: 'UNVERIFIED',
        hiddenAt: null,
        businessVersion: 3,
        branches: [{ id: 'p1', branchStatus: 'ACTIVE', reopensAt: null }],
      })
    })

    it('hide, unhide and archive 404 for a business Admin or non-member, writing nothing', async () => {
      const calls = () => [
        owner.hide('b1', 'me', { version: 2 }),
        owner.unhide('b1', 'me', { version: 2 }),
        owner.archive('b1', 'me', { version: 2 }),
      ]
      iAm('ADMIN')
      for (const c of calls()) await expect(c).rejects.toBeInstanceOf(NotFoundException)
      prisma.businessMembership.findUnique.mockResolvedValue(null)
      for (const c of calls()) await expect(c).rejects.toBeInstanceOf(NotFoundException)
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('unhide of a platform hide is a 409', async () => {
      iAm('OWNER')
      prisma.business.findUnique.mockResolvedValue(bizRow({ hiddenAt: new Date(), hiddenBy: 'platform' }))
      await expect(owner.unhide('b1', 'me', { version: 2 })).rejects.toThrow('Hidden by Hawaleak; contact support')
    })

    it('archive: an active business is archived with the reason; a suspended one is a 409', async () => {
      iAm('OWNER')
      await owner.archive('b1', 'me', { version: 2, reason: 'Closing down' })
      expect(prisma.business.update.mock.calls[0][0].data).toMatchObject({ status: 'ARCHIVED' })
      expect(audits()[0]).toMatchObject({ action: 'business.archived', reason: 'Closing down' })
      prisma.business.findUnique.mockResolvedValue(bizRow({ status: 'SUSPENDED', suspendedFrom: 'ACTIVE' }))
      await expect(owner.archive('b1', 'me', { version: 2 })).rejects.toBeInstanceOf(ConflictException)
    })

    it('a stale version is a 409', async () => {
      iAm('OWNER')
      await expect(owner.hide('b1', 'me', { version: 1 })).rejects.toBeInstanceOf(ConflictException)
    })

    it('every write is a 403 on an archived business', async () => {
      iAm('OWNER', 'ARCHIVED')
      for (const c of [
        owner.hide('b1', 'me', { version: 2 }),
        owner.archive('b1', 'me', { version: 2 }),
        owner.update('b1', 'me', { name: 'x' }),
        owner.setBranchStatus('b1', 'p1', 'me', { status: 'INACTIVE' }),
      ])
        await expect(c).rejects.toBeInstanceOf(ForbiddenException)
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    describe('branch status', () => {
      it('closes a branch temporarily, locking the place and auditing', async () => {
        iAm('OWNER')
        const reopensAt = future(10)
        await owner.setBranchStatus('b1', 'p1', 'me', { status: 'TEMPORARILY_CLOSED', reopensAt })
        expect(prisma.place.update).toHaveBeenCalledWith({
          where: { id: 'p1' },
          data: { branchStatus: 'TEMPORARILY_CLOSED', reopensAt: new Date(reopensAt) },
        })
        expect(audits()).toEqual([expect.objectContaining({ action: 'branch.status_changed', entityType: 'Place', entityId: 'p1' })])
        expect((prisma.$executeRaw.mock.calls.map((c) => (c[0] as string[]).join('?')))).toEqual(
          expect.arrayContaining([expect.stringMatching(/FROM "Place" WHERE id = \? FOR UPDATE/)]),
        )
      })

      it('needs reopensAt (future, within 180 days) to close temporarily', async () => {
        iAm('OWNER')
        for (const reopensAt of [undefined, future(-1), future(200)])
          await expect(owner.setBranchStatus('b1', 'p1', 'me', { status: 'TEMPORARILY_CLOSED', reopensAt })).rejects.toBeInstanceOf(
            BadRequestException,
          )
        expect(prisma.place.update).not.toHaveBeenCalled()
      })

      it("404s for a place that isn't this business's", async () => {
        iAm('OWNER')
        prisma.place.findUnique.mockResolvedValue({ businessId: 'other', branchStatus: 'ACTIVE', reopensAt: null })
        await expect(owner.setBranchStatus('b1', 'p9', 'me', { status: 'INACTIVE' })).rejects.toBeInstanceOf(NotFoundException)
        expect(prisma.place.update).not.toHaveBeenCalled()
      })

      it('404s for a non-member and for an Editor limited to another branch', async () => {
        prisma.businessMembership.findUnique.mockResolvedValue(null)
        await expect(owner.setBranchStatus('b1', 'p1', 'me', { status: 'INACTIVE' })).rejects.toBeInstanceOf(NotFoundException)
        iAm('EDITOR', 'ACTIVE', ['p2'])
        await expect(owner.setBranchStatus('b1', 'p1', 'me', { status: 'INACTIVE' })).rejects.toBeInstanceOf(NotFoundException)
      })

      it('409s on a move outside the table', async () => {
        iAm('OWNER')
        await expect(owner.setBranchStatus('b1', 'p1', 'me', { status: 'ACTIVE' })).rejects.toBeInstanceOf(ConflictException)
      })
    })

    it('GET /me/businesses carries the lifecycle fields', async () => {
      prisma.businessMembership.findMany.mockResolvedValue([
        {
          id: 'm1',
          role: 'OWNER',
          version: 5,
          branches: [],
          business: {
            id: 'b1',
            name: 'Biz',
            nameAr: null,
            status: 'ACTIVE',
            verification: 'VERIFIED',
            hiddenAt: new Date('2026-12-01T00:00:00Z'),
            hiddenBy: 'owner',
            version: 9,
            primaryCategory: { slug: 'pharmacy' },
            places: [],
          },
        },
      ])
      const { items } = await owner.mine('me')
      expect(items[0].version).toBe(5)
      expect(items[0].business).toMatchObject({
        verification: 'VERIFIED',
        hiddenAt: '2026-12-01T00:00:00.000Z',
        hiddenBy: 'owner',
        businessVersion: 9,
        categorySlug: 'pharmacy',
      })
    })
  })

  describe('platform routes', () => {
    const detailRow = {
      id: 'b1',
      name: 'Biz',
      nameAr: null,
      status: 'SUSPENDED',
      verification: 'VERIFIED',
      verifiedAt: new Date('2026-12-01T00:00:00Z'),
      hiddenAt: null,
      hiddenBy: null,
      suspendedFrom: 'ACTIVE',
      archivedAt: null,
      version: 4,
      places: [{ id: 'p1', name: 'P1', nameAr: null, branchStatus: 'ACTIVE', reopensAt: null, areaId: 'a1' }],
      memberships: [
        { role: 'OWNER', userId: 'u1', user: { phone: '+201012345678', email: null } },
        { role: 'EDITOR', userId: 'u2', user: { phone: '+201112345679', email: 'e@x.com' } },
      ],
    }
    const admin = (calls: () => Promise<unknown>[]) => calls()

    beforeEach(() => {
      // first findUnique = existence check / lifecycle read; later ones = the detail
      prisma.business.findUnique.mockImplementation((args: { select: Record<string, unknown> }) =>
        Promise.resolve(args.select.places ? detailRow : args.select.version ? bizRow() : { id: 'b1' }),
      )
    })

    it('GET returns the platform detail: owner masked, member count, audit', async () => {
      prisma.auditEvent.findMany.mockResolvedValue([
        { id: 'e1', at: new Date('2026-12-02T00:00:00Z'), actorId: 'admin', actorDomain: 'platform', action: 'business.suspended', reason: 'x', before: {}, after: {} },
      ])
      prisma.claimRequest.findMany.mockResolvedValue([
        {
          id: 'cr1',
          channel: 'CARD',
          status: 'APPROVED',
          placeId: 'p1',
          claimantId: 'u1',
          claimant: { phone: '+201012345678' },
          createdAt: new Date('2026-12-03T00:00:00Z'),
          decidedAt: new Date('2026-12-03T00:00:00Z'),
          reason: null,
        },
      ])
      const { data } = await platform.get('b1')
      expect(prisma.claimRequest.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { businessId: 'b1' }, take: 20 }),
      )
      expect(data.claims).toEqual([
        {
          id: 'cr1',
          channel: 'CARD',
          status: 'APPROVED',
          placeId: 'p1',
          claimant: { userId: 'u1', phoneMasked: expect.not.stringContaining('1234567') },
          createdAt: '2026-12-03T00:00:00.000Z',
          decidedAt: '2026-12-03T00:00:00.000Z',
          reason: null,
        },
      ])
      expect(data).toMatchObject({
        id: 'b1',
        status: 'SUSPENDED',
        suspendedFrom: 'ACTIVE',
        version: 4,
        memberCount: 2,
        verifiedAt: '2026-12-01T00:00:00.000Z',
        branches: [{ id: 'p1', areaId: 'a1', branchStatus: 'ACTIVE', reopensAt: null }],
        owner: { userId: 'u1', email: null },
        audit: [{ id: 'e1', action: 'business.suspended' }],
      })
      expect(data.owner?.phoneMasked).not.toContain('1234567')
      expect(prisma.auditEvent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { entityType: 'Business', entityId: 'b1' }, take: 20 }),
      )
    })

    it('404s on every route for an unknown business, writing nothing', async () => {
      prisma.business.findUnique.mockResolvedValue(null)
      for (const c of admin(() => [
        platform.get('x'),
        platform.suspend('x', 'a', { version: 0, reason: 'abuse' }),
        platform.lift('x', 'a', { version: 0 }),
        platform.hide('x', 'a', { version: 0, reason: 'abuse' }),
        platform.unhide('x', 'a', { version: 0 }),
        platform.archive('x', 'a', { version: 0, reason: 'abuse' }),
        platform.restore('x', 'a', { version: 0 }),
        platform.setBranchStatus('x', 'p1', 'a', { status: 'INACTIVE' }),
      ]))
        await expect(c).rejects.toBeInstanceOf(NotFoundException)
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('suspend writes SUSPENDED as a platform actor with the reason, and returns the platform detail', async () => {
      const res = await platform.suspend('b1', 'admin', { version: 2, reason: 'Fraud' })
      expect(prisma.business.update.mock.calls[0][0].data).toMatchObject({ status: 'SUSPENDED', suspendedFrom: 'ACTIVE' })
      expect(audits()).toEqual([
        expect.objectContaining({ actorId: 'admin', actorDomain: 'platform', action: 'business.suspended', reason: 'Fraud' }),
      ])
      expect(res.data.version).toBe(4)
    })

    it('lift, restore and unhide go through the same path', async () => {
      prisma.business.findUnique.mockImplementation((args: { select: Record<string, unknown> }) =>
        Promise.resolve(
          args.select.places
            ? detailRow
            : args.select.version
              ? bizRow({ status: 'SUSPENDED', suspendedFrom: 'ACTIVE', hiddenAt: new Date(), hiddenBy: 'owner' })
              : { id: 'b1' },
        ),
      )
      await platform.lift('b1', 'admin', { version: 2 })
      await platform.unhide('b1', 'admin', { version: 2 })
      expect(audits().map((a) => a.action)).toEqual(['business.suspension_lifted', 'business.unhidden'])
    })

    it('a platform hide overrides an owner hide; a branch status change is a platform audit', async () => {
      prisma.business.findUnique.mockImplementation((args: { select: Record<string, unknown> }) =>
        Promise.resolve(
          args.select.places ? detailRow : args.select.version ? bizRow({ hiddenAt: new Date(), hiddenBy: 'owner' }) : { id: 'b1' },
        ),
      )
      await platform.hide('b1', 'admin', { version: 2, reason: 'Moderation hold' })
      expect(prisma.business.update.mock.calls[0][0].data.hiddenBy).toBe('platform')
      await platform.setBranchStatus('b1', 'p1', 'admin', { status: 'INACTIVE' })
      expect(audits().map((a) => [a.action, a.actorDomain])).toEqual([
        ['business.hidden', 'platform'],
        ['branch.status_changed', 'platform'],
      ])
    })
  })

  describe('DTOs', () => {
    const errs = async (cls: new () => object, body: object) =>
      (await validate(plainToInstance(cls, body))).map((e) => e.property).sort()

    it('reason is trimmed and 3 to 500 characters; required only on RequiredReasonDto', async () => {
      expect(await errs(RequiredReasonDto, { version: 1 })).toEqual(['reason'])
      expect(await errs(RequiredReasonDto, { version: 1, reason: '  ab ' })).toEqual(['reason'])
      expect(await errs(RequiredReasonDto, { version: 1, reason: 'x'.repeat(501) })).toEqual(['reason'])
      expect(await errs(RequiredReasonDto, { version: 1, reason: ' abc ' })).toEqual([])
      expect(await errs(OptionalReasonDto, { version: 1 })).toEqual([])
      expect(await errs(OptionalReasonDto, { version: 1, reason: 'no' })).toEqual(['reason'])
    })

    it('version is a non-negative integer', async () => {
      for (const version of [undefined, -1, 1.5, '2'])
        expect(await errs(OptionalReasonDto, { version })).toEqual(['version'])
    })

    it('branch status takes only ACTIVE, TEMPORARILY_CLOSED, INACTIVE and an ISO reopensAt', async () => {
      expect(await errs(BranchStatusDto, { status: 'DRAFT' })).toEqual(['status'])
      expect(await errs(BranchStatusDto, { status: 'ACTIVE', reopensAt: 'soon' })).toEqual(['reopensAt'])
      expect(await errs(BranchStatusDto, { status: 'TEMPORARILY_CLOSED', reopensAt: future(3) })).toEqual([])
    })
  })

  describe('permission metadata', () => {
    const perm = (c: { prototype: object }, h: string) =>
      Reflect.getMetadata(PERMISSION_KEY, (c.prototype as Record<string, object>)[h])
    it('platform routes ask for the right permission', () => {
      const C = PlatformBusinessesController
      expect(perm(C, 'get')).toBe('owners.manage')
      for (const h of ['suspend', 'lift', 'hide', 'unhide', 'setBranchStatus']) expect(perm(C, h)).toBe('business.suspend')
      for (const h of ['archive', 'restore']) expect(perm(C, h)).toBe('business.archive')
    })
    it('owner routes sit under business.access at class level', () => {
      expect(Reflect.getMetadata(PERMISSION_KEY, BusinessesController)).toBe('business.access')
      for (const h of ['hide', 'unhide', 'archive', 'setBranchStatus'])
        expect(typeof (BusinessesController.prototype as unknown as Record<string, unknown>)[h]).toBe('function')
    })
  })
})
