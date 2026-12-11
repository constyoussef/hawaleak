import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { PrismaService } from '../../prisma.service'
import { hashClaimCode, normalizeClaimCode } from '../claims/claim-code'
import { BusinessAccess } from './business-access.service'
import { BusinessesService } from './businesses.service'
import { CreateInviteDto, UpdateMemberDto } from './dto/business.dto'

describe('BusinessesService (P1.4)', () => {
  let service: BusinessesService
  const prisma = {
    business: { findUniqueOrThrow: jest.fn(), update: jest.fn() },
    businessMembership: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    membershipBranch: { deleteMany: jest.fn(), createMany: jest.fn() },
    businessInvite: { create: jest.fn() },
    place: { count: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    auditEvent: { create: jest.fn() },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
  }
  const audits = () => prisma.auditEvent.create.mock.calls.map((c) => c[0].data)

  /** The caller ('me') is a member of b1 with this role. */
  const iAm = (role: string, status = 'ACTIVE') =>
    prisma.businessMembership.findUnique.mockResolvedValue({
      id: 'm-me',
      businessId: 'b1',
      userId: 'me',
      role,
      status,
      version: 0,
      branches: [],
      business: { status: 'ACTIVE' },
    })
  /** The member a route acts on. */
  const target = (over = {}) =>
    prisma.businessMembership.findFirst.mockResolvedValue({
      id: 'm2',
      businessId: 'b1',
      userId: 'u2',
      role: 'EDITOR',
      version: 3,
      source: 'INVITE',
      status: 'ACTIVE',
      branches: [],
      ...over,
    })

  beforeEach(async () => {
    jest.clearAllMocks()
    prisma.$transaction.mockImplementation((fn) => fn(prisma))
    prisma.businessMembership.updateMany.mockResolvedValue({ count: 1 })
    prisma.businessMembership.findMany.mockResolvedValue([])
    prisma.business.findUniqueOrThrow.mockResolvedValue({ id: 'b1', name: 'Biz', nameAr: null, places: [] })
    prisma.businessInvite.create.mockResolvedValue({ id: 'inv1' })
    const moduleRef = await Test.createTestingModule({
      providers: [BusinessesService, BusinessAccess, { provide: PrismaService, useValue: prisma }],
    }).compile()
    service = moduleRef.get(BusinessesService)
  })

  describe('access', () => {
    const routes = () => [
      service.get('b1', 'me'),
      service.update('b1', 'me', { name: 'x' }),
      service.members('b1', 'me'),
      service.updateMember('b1', 'm2', 'me', { version: 3, role: 'VIEWER' }),
      service.removeMember('b1', 'm2', 'me'),
      service.createInvite('b1', 'me', { role: 'VIEWER' }),
    ]

    it('404s on every route for a non-member, writing nothing', async () => {
      prisma.businessMembership.findUnique.mockResolvedValue(null)
      for (const call of routes()) await expect(call).rejects.toBeInstanceOf(NotFoundException)
      expect(prisma.$transaction).not.toHaveBeenCalled()
      expect(prisma.auditEvent.create).not.toHaveBeenCalled()
    })

    it('404s on every route for a removed member', async () => {
      iAm('OWNER', 'REMOVED')
      for (const call of routes()) await expect(call).rejects.toBeInstanceOf(NotFoundException)
    })

    it.each(['BRANCH_MANAGER', 'EDITOR', 'STAFF', 'VIEWER'])(
      'a %s can view the business but not edit it or manage members',
      async (role) => {
        iAm(role)
        target()
        await expect(service.get('b1', 'me')).resolves.toBeDefined()
        for (const call of routes().slice(1)) await expect(call).rejects.toBeInstanceOf(NotFoundException)
        expect(prisma.auditEvent.create).not.toHaveBeenCalled()
      },
    )
  })

  it('PATCH /businesses/:id changes the name and audits before and after', async () => {
    iAm('ADMIN')
    prisma.business.findUniqueOrThrow.mockResolvedValueOnce({ name: 'Old', nameAr: null })
    await service.update('b1', 'me', { name: 'New' })
    expect(prisma.business.update).toHaveBeenCalledWith({ where: { id: 'b1' }, data: { name: 'New' } })
    expect(audits()).toEqual([
      expect.objectContaining({
        actorId: 'me',
        actorDomain: 'business',
        action: 'business.updated',
        before: { name: 'Old', nameAr: null },
        after: { name: 'New', nameAr: null },
      }),
    ])
  })

  describe('PATCH /businesses/:id name sync (P2.7)', () => {
    it('writes the new name to the only branch while the business is a draft', async () => {
      iAm('ADMIN')
      prisma.business.findUniqueOrThrow.mockResolvedValueOnce({ name: 'Old', nameAr: null, status: 'DRAFT' })
      prisma.place.findMany.mockResolvedValue([{ id: 'p1' }])
      await service.update('b1', 'me', { name: 'New', nameAr: 'جديد' })
      expect(prisma.place.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { name: 'New', nameAr: 'جديد' } })
      // the status is not part of the audit
      expect(audits()[0]).toMatchObject({ before: { name: 'Old', nameAr: null }, after: { name: 'New', nameAr: 'جديد' } })
    })

    it('only writes the fields that were sent', async () => {
      iAm('ADMIN')
      prisma.business.findUniqueOrThrow.mockResolvedValueOnce({ name: 'Old', nameAr: null, status: 'DRAFT' })
      prisma.place.findMany.mockResolvedValue([{ id: 'p1' }])
      await service.update('b1', 'me', { name: 'New' })
      expect(prisma.place.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { name: 'New' } })
    })

    it('leaves the branch alone when there are several', async () => {
      iAm('ADMIN')
      prisma.business.findUniqueOrThrow.mockResolvedValueOnce({ name: 'Old', nameAr: null, status: 'DRAFT' })
      prisma.place.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }])
      await service.update('b1', 'me', { name: 'New' })
      expect(prisma.place.update).not.toHaveBeenCalled()
    })

    it.each(['ACTIVE', 'SUSPENDED', 'ARCHIVED'])('never touches branches of a %s business', async (status) => {
      iAm('ADMIN')
      prisma.business.findUniqueOrThrow.mockResolvedValueOnce({ name: 'Old', nameAr: null, status })
      await service.update('b1', 'me', { name: 'New' })
      expect(prisma.place.findMany).not.toHaveBeenCalled()
      expect(prisma.place.update).not.toHaveBeenCalled()
    })
  })

  it('members: phones masked except the caller’s own', async () => {
    iAm('OWNER')
    const row = (userId: string, phone: string) => ({
      id: `m-${userId}`,
      userId,
      role: 'ADMIN',
      status: 'ACTIVE',
      version: 0,
      source: 'CARD',
      createdAt: new Date('2026-12-01T00:00:00Z'),
      branches: [],
      user: { phone },
    })
    prisma.businessMembership.findMany.mockResolvedValue([row('me', '+201012345678'), row('u2', '+201112345679')])
    const { items } = await service.members('b1', 'me')
    expect(items.map((m) => [m.phone, m.isMe])).toEqual([
      ['+201012345678', true],
      ['+20 11•••••679', false],
    ])
  })

  describe('updateMember', () => {
    beforeEach(() => iAm('ADMIN'))

    it('changes role and branches at the read version, then audits', async () => {
      target()
      prisma.place.count.mockResolvedValue(1)
      await service.updateMember('b1', 'm2', 'me', { version: 3, role: 'BRANCH_MANAGER', placeIds: ['p1'] })
      expect((prisma.$executeRaw.mock.calls[0][0] as string[]).join('?')).toMatch(/FROM "Business" WHERE id = \? FOR UPDATE/)
      expect(prisma.place.count).toHaveBeenCalledWith({ where: { id: { in: ['p1'] }, businessId: 'b1' } })
      expect(prisma.businessMembership.updateMany).toHaveBeenCalledWith({
        where: { id: 'm2', version: 3, status: 'ACTIVE' },
        data: { role: 'BRANCH_MANAGER', version: { increment: 1 } },
      })
      expect(prisma.membershipBranch.deleteMany).toHaveBeenCalledWith({ where: { membershipId: 'm2' } })
      expect(prisma.membershipBranch.createMany).toHaveBeenCalledWith({ data: [{ membershipId: 'm2', placeId: 'p1' }] })
      expect(audits()).toEqual([
        expect.objectContaining({
          action: 'membership.role_changed',
          entityId: 'm2',
          before: expect.objectContaining({ role: 'EDITOR', placeIds: [] }),
          after: expect.objectContaining({ role: 'BRANCH_MANAGER', placeIds: ['p1'] }),
        }),
      ])
    })

    it('409s on a stale version, writing nothing', async () => {
      target({ version: 4 })
      await expect(service.updateMember('b1', 'm2', 'me', { version: 3, role: 'VIEWER' })).rejects.toBeInstanceOf(
        ConflictException,
      )
      expect(prisma.businessMembership.updateMany).not.toHaveBeenCalled()
    })

    it('409s when the row changed between the read and the write', async () => {
      target()
      prisma.businessMembership.updateMany.mockResolvedValue({ count: 0 })
      await expect(service.updateMember('b1', 'm2', 'me', { version: 3, role: 'VIEWER' })).rejects.toBeInstanceOf(
        ConflictException,
      )
      expect(prisma.membershipBranch.deleteMany).not.toHaveBeenCalled()
      expect(prisma.auditEvent.create).not.toHaveBeenCalled()
    })

    it("never changes the Owner's role", async () => {
      target({ role: 'OWNER' })
      await expect(service.updateMember('b1', 'm2', 'me', { version: 3, role: 'ADMIN' })).rejects.toBeInstanceOf(
        BadRequestException,
      )
      expect(prisma.businessMembership.updateMany).not.toHaveBeenCalled()
    })

    it('never makes anyone Owner (the DTO refuses it)', async () => {
      const dto = plainToInstance(UpdateMemberDto, { version: 0, role: 'OWNER' })
      expect((await validate(dto)).map((e) => e.property)).toEqual(['role'])
    })

    it('refuses branch limits for roles that cover every branch, and other businesses’ places', async () => {
      target()
      await expect(
        service.updateMember('b1', 'm2', 'me', { version: 3, role: 'ADMIN', placeIds: ['p1'] }),
      ).rejects.toBeInstanceOf(BadRequestException)
      prisma.place.count.mockResolvedValue(0)
      await expect(service.updateMember('b1', 'm2', 'me', { version: 3, placeIds: ['elsewhere'] })).rejects.toThrow(
        'Every branch must be a place of this business',
      )
      expect(prisma.businessMembership.updateMany).not.toHaveBeenCalled()
    })

    it('drops the branch limit when the role no longer allows one', async () => {
      target({ branches: [{ placeId: 'p1' }] })
      await service.updateMember('b1', 'm2', 'me', { version: 3, role: 'VIEWER' })
      expect(prisma.membershipBranch.deleteMany).toHaveBeenCalled()
      expect(prisma.membershipBranch.createMany).not.toHaveBeenCalled()
    })

    it('404s for a member of another business (or a removed one)', async () => {
      prisma.businessMembership.findFirst.mockResolvedValue(null)
      await expect(service.updateMember('b1', 'mx', 'me', { version: 0 })).rejects.toBeInstanceOf(NotFoundException)
      expect(prisma.businessMembership.findFirst.mock.calls[0][0].where).toEqual({
        id: 'mx',
        businessId: 'b1',
        status: 'ACTIVE',
      })
    })
  })

  describe('removeMember', () => {
    it('an Admin removes an Editor: REMOVED, audited, no promotion', async () => {
      iAm('ADMIN')
      target()
      await service.removeMember('b1', 'm2', 'me')
      expect(prisma.businessMembership.updateMany).toHaveBeenCalledWith({
        where: { id: 'm2', status: 'ACTIVE' },
        data: expect.objectContaining({ status: 'REMOVED' }),
      })
      expect(prisma.businessMembership.update).not.toHaveBeenCalled()
      expect(audits()).toEqual([expect.objectContaining({ action: 'membership.removed', reason: 'Removed by a business admin' })])
    })

    it('nobody removes the Owner here, not even the Owner (last-Owner rule)', async () => {
      iAm('ADMIN')
      target({ role: 'OWNER' })
      await expect(service.removeMember('b1', 'm2', 'me')).rejects.toBeInstanceOf(ConflictException)
      iAm('OWNER')
      target({ id: 'm-me', userId: 'me', role: 'OWNER' })
      await expect(service.removeMember('b1', 'm-me', 'me')).rejects.toBeInstanceOf(ConflictException)
      expect(prisma.businessMembership.updateMany).not.toHaveBeenCalled()
    })

    it('any member may leave', async () => {
      iAm('VIEWER')
      target({ id: 'm-me', userId: 'me', role: 'VIEWER' })
      await service.removeMember('b1', 'm-me', 'me')
      expect(audits()).toEqual([expect.objectContaining({ action: 'membership.removed', reason: 'Left the business' })])
    })
  })

  describe('createInvite', () => {
    it('stores only the hash, valid 7 days, with role and branches', async () => {
      iAm('OWNER')
      prisma.place.count.mockResolvedValue(1)
      const res = await service.createInvite('b1', 'me', { role: 'STAFF', placeIds: ['p1', 'p1'] })
      expect(res.data.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)
      const plain = normalizeClaimCode(res.data.code)!
      const data = prisma.businessInvite.create.mock.calls[0][0].data
      expect(data).toMatchObject({ codeHash: hashClaimCode(plain), businessId: 'b1', role: 'STAFF', placeIds: ['p1'], createdById: 'me' })
      expect(JSON.stringify(data)).not.toContain(plain)
      const days = (data.expiresAt.getTime() - Date.now()) / 86_400_000
      expect(days).toBeGreaterThan(6.99)
      expect(days).toBeLessThanOrEqual(7)
      expect(audits()).toEqual([expect.objectContaining({ action: 'invite.created', entityType: 'BusinessInvite', entityId: 'inv1' })])
    })

    it('refuses branches for a role that covers all of them', async () => {
      iAm('OWNER')
      await expect(service.createInvite('b1', 'me', { role: 'VIEWER', placeIds: ['p1'] })).rejects.toBeInstanceOf(
        BadRequestException,
      )
      expect(prisma.businessInvite.create).not.toHaveBeenCalled()
    })

    it('never invites an Owner (the DTO refuses it)', async () => {
      const dto = plainToInstance(CreateInviteDto, { role: 'OWNER' })
      expect((await validate(dto)).map((e) => e.property)).toEqual(['role'])
    })
  })
})
