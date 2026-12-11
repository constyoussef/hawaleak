import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { Prisma, UserRole } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { PrismaService } from '../../prisma.service'
import { clientContext } from './client-context'
import { hashClaimCode } from '../claims/claim-code'
import { AuthService } from './auth.service'
import { SessionsService } from './sessions.service'
import { MfaService } from './mfa/mfa.service'

const PHONE = '+201012345678'
const CODE = 'ABCD2345'

describe('AuthService owner flows', () => {
  let service: AuthService
  let hash: string
  const tx = {
    user: { create: jest.fn() },
    claimCode: { updateMany: jest.fn() },
    businessInvite: { updateMany: jest.fn() },
    place: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn() },
    business: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    claimRequest: { create: jest.fn() },
    businessMembership: {
      findUnique: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    membershipBranch: { deleteMany: jest.fn() },
    auditEvent: { create: jest.fn() },
    $executeRaw: jest.fn(),
  }
  const prisma = {
    user: { findUnique: jest.fn() },
    claimCode: { findUnique: jest.fn() },
    businessInvite: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  }
  /** Card-created members and active Owners of business b1. */
  let cardMembers = 0
  let owners = 0
  const sessions = {
    start: jest.fn().mockResolvedValue({ accessToken: 'signed-token' }),
  }
  const mfa = {}

  const owner = (over = {}) => ({
    id: 'o1',
    role: UserRole.PLACE_OWNER,
    email: null,
    phone: PHONE,
    password: hash,
    ...over,
  })
  const validCode = (over = {}) => ({
    id: 'c1',
    placeId: 'p1',
    usedAt: null,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 86_400_000),
    ...over,
  })
  const dto = {
    code: 'abcd-2345',
    phone: '010 1234 5678',
    password: 'correct-password',
  }

  beforeAll(async () => {
    hash = await bcrypt.hash('correct-password', 4)
  })

  beforeEach(async () => {
    jest.clearAllMocks()
    prisma.$transaction.mockImplementation((fn) => fn(tx))
    tx.claimCode.updateMany.mockResolvedValue({ count: 1 })
    tx.businessInvite.updateMany.mockResolvedValue({ count: 1 })
    tx.place.findUnique.mockResolvedValue({
      businessId: 'b1',
      name: 'Pharmacy',
      nameAr: null,
      categoryId: 'cat1',
    })
    tx.place.findMany.mockImplementation(({ where }) =>
      where.id.in.filter((id: string) => id !== 'gone').map((id: string) => ({ id })),
    )
    tx.business.create.mockResolvedValue({ id: 'b-new' })
    tx.business.findUnique.mockResolvedValue({ verification: 'UNVERIFIED' })
    tx.business.update.mockResolvedValue({})
    tx.claimRequest.create.mockResolvedValue({ id: 'cr1' })
    tx.businessMembership.findUnique.mockResolvedValue(null)
    cardMembers = 0
    owners = 0
    tx.businessMembership.count.mockImplementation(({ where }) =>
      where.role === 'OWNER' ? owners : cardMembers,
    )
    tx.businessMembership.create.mockResolvedValue({ id: 'm-new' })
    tx.$executeRaw.mockResolvedValue(1)
    tx.user.create.mockResolvedValue({
      id: 'new1',
      role: UserRole.PLACE_OWNER,
      email: null,
      phone: PHONE,
    })
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: SessionsService, useValue: sessions },
        { provide: MfaService, useValue: mfa },
      ],
    }).compile()
    service = moduleRef.get(AuthService)
  })

  describe('ownerLogin', () => {
    it('gives the same 401 for an unknown phone and a wrong password', async () => {
      prisma.user.findUnique.mockResolvedValue(null)
      const unknown = await service
        .ownerLogin({ phone: '01012345678', password: 'whatever1' })
        .catch((e) => e)
      prisma.user.findUnique.mockResolvedValue(owner())
      const wrong = await service
        .ownerLogin({ phone: '01012345678', password: 'wrong-password' })
        .catch((e) => e)
      expect(unknown).toBeInstanceOf(UnauthorizedException)
      expect(wrong).toBeInstanceOf(UnauthorizedException)
      expect(unknown.message).toBe(wrong.message)
      expect(sessions.start).not.toHaveBeenCalled()
    })

    it('forbids a non-owner account with the right password', async () => {
      prisma.user.findUnique.mockResolvedValue(owner({ role: UserRole.ADMIN }))
      await expect(
        service.ownerLogin({
          phone: '01012345678',
          password: 'correct-password',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException)
    })

    it.each([UserRole.DATA_ENTRY, UserRole.ADMIN])('still refuses a %s account', async (role) => {
      prisma.user.findUnique.mockResolvedValue(owner({ role }))
      await expect(
        service.ownerLogin({ phone: '01012345678', password: 'correct-password' }),
      ).rejects.toBeInstanceOf(ForbiddenException)
      expect(sessions.start).not.toHaveBeenCalled()
    })

    it('lets a USER who signed up in the app sign in to follow their claims', async () => {
      prisma.user.findUnique.mockResolvedValue(owner({ role: UserRole.USER }))
      const res = await service.ownerLogin({ phone: '01012345678', password: 'correct-password' })
      expect(sessions.start).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'o1', role: UserRole.USER }),
        'owner',
        { refresh: false, audience: 'app' },
      )
      expect(res.data.user.role).toBe(UserRole.USER)
    })

    it.each([
      ['no header', 'app'],
      ['business', 'business'],
      ['admin', 'admin'],
      ['something else', 'app'],
    ] as const)('owner login with %s starts a session with audience %s', async (header, aud) => {
      prisma.user.findUnique.mockResolvedValue(owner())
      const client = clientContext(header === 'no header' ? {} : { 'x-client-app': header })
      await service.ownerLogin({ phone: '01012345678', password: 'correct-password' }, client)
      expect(sessions.start).toHaveBeenCalledWith(expect.anything(), 'owner', expect.objectContaining({ audience: aud }))
    })

    it('looks up the normalised phone and signs a phone token', async () => {
      prisma.user.findUnique.mockResolvedValue(owner())
      const res = await service.ownerLogin({
        phone: '٠١٠١٢٣٤٥٦٧٨',
        password: 'correct-password',
      })
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { phone: PHONE },
      })
      expect(sessions.start).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'o1',
          role: UserRole.PLACE_OWNER,
          phone: PHONE,
        }),
        'owner',
        { refresh: false, audience: 'app' },
      )
      expect(res.data.user).toEqual({
        id: 'o1',
        role: UserRole.PLACE_OWNER,
        email: null,
        phone: PHONE,
      })
      expect(JSON.stringify(res)).not.toContain(hash)
    })

    it('rejects a malformed phone with 400', async () => {
      await expect(
        service.ownerLogin({ phone: '123', password: 'x' }),
      ).rejects.toBeInstanceOf(BadRequestException)
    })
  })

  describe('ownerSignup (P2.8)', () => {
    const signup = { phone: '010 1234 5678', password: 'correct-password' }
    const created = { id: 'u1', role: UserRole.USER, email: null, phone: PHONE }

    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(null)
      tx.user.create.mockResolvedValue(created)
    })

    it('creates a plain USER with the normalised phone and a bcrypt hash, audits it, and returns owner tokens', async () => {
      const res = await service.ownerSignup(signup)
      const data = tx.user.create.mock.calls[0][0].data
      expect(data.phone).toBe(PHONE)
      expect(data.role).toBe(UserRole.USER)
      expect(data.password).not.toBe('correct-password')
      expect(await bcrypt.compare('correct-password', data.password)).toBe(true)
      expect(tx.auditEvent.create.mock.calls[0][0].data).toMatchObject({
        action: 'user.signed_up',
        entityType: 'User',
        entityId: 'u1',
        actorId: 'u1',
      })
      expect(sessions.start).toHaveBeenCalledWith(created, 'owner', { refresh: false, audience: 'app' })
      expect(res.data.user).toEqual({ id: 'u1', role: UserRole.USER, email: null, phone: PHONE })
      expect(JSON.stringify(res)).not.toContain(data.password)
    })

    it('409s with a generic message when the phone exists, whatever its role', async () => {
      for (const role of [UserRole.USER, UserRole.PLACE_OWNER, UserRole.ADMIN]) {
        prisma.user.findUnique.mockResolvedValue({ id: 'x', role })
        const e = await service.ownerSignup(signup).catch((err) => err)
        expect(e).toBeInstanceOf(ConflictException)
        expect(e.message).toBe('This phone number is already registered')
      }
      expect(tx.user.create).not.toHaveBeenCalled()
      expect(sessions.start).not.toHaveBeenCalled()
    })

    it('409s, not 500, when two sign-ups race on the unique index', async () => {
      tx.user.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint', { code: 'P2002', clientVersion: 'x' }),
      )
      const e = await service.ownerSignup(signup).catch((err) => err)
      expect(e).toBeInstanceOf(ConflictException)
      expect(e.message).toBe('This phone number is already registered')
      expect(sessions.start).not.toHaveBeenCalled()
    })

    it('rethrows other database errors', async () => {
      tx.user.create.mockRejectedValue(new Error('db down'))
      await expect(service.ownerSignup(signup)).rejects.toThrow('db down')
    })

    it('400s a malformed phone before touching the database', async () => {
      await expect(service.ownerSignup({ phone: '123', password: 'correct-password' })).rejects.toBeInstanceOf(
        BadRequestException,
      )
      expect(prisma.user.findUnique).not.toHaveBeenCalled()
    })
  })

  describe('claim (P1.4: memberships)', () => {
    const joined = () => tx.businessMembership.create.mock.calls[0][0].data

    it('creates an owner for a new phone, consuming the code and making them the Owner in one transaction', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(null)

      const res = await service.claim(dto)

      expect(prisma.claimCode.findUnique).toHaveBeenCalledWith({
        where: { codeHash: hashClaimCode(CODE) },
      })
      expect(prisma.$transaction).toHaveBeenCalledTimes(1)
      const created = tx.user.create.mock.calls[0][0].data
      expect(created).toMatchObject({
        phone: PHONE,
        role: UserRole.PLACE_OWNER,
      })
      expect(created.password).not.toBe('correct-password')
      expect(await bcrypt.compare('correct-password', created.password)).toBe(
        true,
      )
      const upd = tx.claimCode.updateMany.mock.calls[0][0]
      expect(upd.where).toMatchObject({
        id: 'c1',
        usedAt: null,
        revokedAt: null,
      })
      expect(upd.where.expiresAt.gt).toBeInstanceOf(Date)
      expect(upd.data).toMatchObject({ usedById: 'new1' })
      expect(joined()).toEqual({
        businessId: 'b1',
        userId: 'new1',
        role: 'OWNER',
        source: 'CARD',
        status: 'ACTIVE',
        branches: { create: [] },
      })
      expect(tx.auditEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          actorId: 'new1',
          actorDomain: 'business',
          action: 'membership.created',
          entityType: 'BusinessMembership',
          entityId: 'm-new',
          after: expect.objectContaining({ role: 'OWNER', source: 'CARD' }),
        }),
      })
      expect(res.data.accessToken).toBe('signed-token')
      expect(sessions.start).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'new1',
          role: UserRole.PLACE_OWNER,
          phone: PHONE,
        }),
        'owner',
        { refresh: false, audience: 'app' },
      )
    })

    describe('claim request (P2.3)', () => {
      const verifiedAudits = () =>
        tx.auditEvent.create.mock.calls
          .map((c) => c[0].data)
          .filter((d) => d.action === 'business.verified')

      it('writes one APPROVED CARD claim request carrying the code id', async () => {
        prisma.claimCode.findUnique.mockResolvedValue(validCode())
        prisma.user.findUnique.mockResolvedValue(null)
        await service.claim(dto)
        expect(tx.claimRequest.create).toHaveBeenCalledTimes(1)
        const data = tx.claimRequest.create.mock.calls[0][0].data
        expect(data).toEqual({
          businessId: 'b1',
          placeId: 'p1',
          claimantId: 'new1',
          channel: 'CARD',
          status: 'APPROVED',
          claimCodeId: 'c1',
          decidedAt: expect.any(Date),
        })
        expect(data.decidedById).toBeUndefined()
      })

      it('verifies an UNVERIFIED business and audits it', async () => {
        prisma.claimCode.findUnique.mockResolvedValue(validCode())
        prisma.user.findUnique.mockResolvedValue(null)
        await service.claim(dto)
        expect(tx.business.update).toHaveBeenCalledWith({
          where: { id: 'b1' },
          data: {
            verification: 'VERIFIED',
            verifiedAt: expect.any(Date),
            version: { increment: 1 },
          },
        })
        expect(verifiedAudits()).toEqual([
          expect.objectContaining({
            actorId: 'new1',
            actorDomain: 'business',
            entityType: 'Business',
            entityId: 'b1',
            before: { verification: 'UNVERIFIED' },
            after: { verification: 'VERIFIED' },
          }),
        ])
      })

      it('a second card on an already VERIFIED business writes a claim request but no second verification', async () => {
        prisma.claimCode.findUnique.mockResolvedValue(validCode())
        prisma.user.findUnique.mockResolvedValue(owner())
        owners = 1
        cardMembers = 1
        tx.business.findUnique.mockResolvedValue({ verification: 'VERIFIED' })
        await service.claim(dto)
        expect(tx.claimRequest.create).toHaveBeenCalledTimes(1)
        expect(tx.business.update).not.toHaveBeenCalled()
        expect(verifiedAudits()).toHaveLength(0)
      })

      it.each([
        ['already a member', () => tx.businessMembership.findUnique.mockResolvedValue({ id: 'm', status: 'ACTIVE', businessId: 'b1', userId: 'o1', role: 'EDITOR', source: 'INVITE', branches: [] }), 'o1'],
        ['max owners', () => { cardMembers = 3 }, 'o1'],
        ['an invalid code', () => prisma.claimCode.findUnique.mockResolvedValue(validCode({ usedAt: new Date() })), 'o1'],
      ])('writes no claim request on a refusal: %s', async (_n, arrange) => {
        prisma.claimCode.findUnique.mockResolvedValue(validCode())
        prisma.user.findUnique.mockResolvedValue(owner())
        ;(arrange as () => void)()
        await expect(service.claim(dto)).rejects.toBeDefined()
        expect(tx.claimRequest.create).not.toHaveBeenCalled()
        expect(tx.business.update).not.toHaveBeenCalled()
      })
    })

    it('makes a later claimer an Admin when the business already has an Owner', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(owner())
      owners = 1
      cardMembers = 1
      await service.claim(dto)
      expect(tx.user.create).not.toHaveBeenCalled()
      expect(joined()).toMatchObject({ userId: 'o1', role: 'ADMIN', source: 'CARD' })
    })

    it('brings back a removed member instead of adding a second row', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(owner())
      tx.businessMembership.findUnique.mockResolvedValue({
        id: 'm-old',
        businessId: 'b1',
        userId: 'o1',
        role: 'EDITOR',
        status: 'REMOVED',
        source: 'INVITE',
        branches: [{ placeId: 'p1' }],
      })
      await service.claim(dto)
      expect(tx.businessMembership.create).not.toHaveBeenCalled()
      expect(tx.membershipBranch.deleteMany).toHaveBeenCalledWith({ where: { membershipId: 'm-old' } })
      expect(tx.businessMembership.update).toHaveBeenCalledWith({
        where: { id: 'm-old' },
        data: expect.objectContaining({
          role: 'OWNER',
          source: 'CARD',
          status: 'ACTIVE',
          removedAt: null,
          version: { increment: 1 },
        }),
      })
    })

    it('creates the business on the spot for a place that has none yet', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(null)
      tx.place.findUnique.mockResolvedValue({
        businessId: null,
        name: 'New place',
        nameAr: 'مكان',
        categoryId: 'cat1',
      })
      await service.claim(dto)
      expect(tx.business.create).toHaveBeenCalledWith({
        data: { name: 'New place', nameAr: 'مكان', primaryCategoryId: 'cat1' },
        select: { id: true },
      })
      expect(tx.place.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { businessId: 'b-new' } })
      expect(joined()).toMatchObject({ businessId: 'b-new', role: 'OWNER' })
    })

    it('401s on a wrong password for an existing owner, without burning the code', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(owner())
      await expect(
        service.claim({ ...dto, password: 'wrong-password' }),
      ).rejects.toBeInstanceOf(UnauthorizedException)
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it.each([UserRole.ADMIN, UserRole.DATA_ENTRY, UserRole.USER])(
      '401s when the phone belongs to %s',
      async (role) => {
        prisma.claimCode.findUnique.mockResolvedValue(validCode())
        prisma.user.findUnique.mockResolvedValue(owner({ role }))
        await expect(service.claim(dto)).rejects.toBeInstanceOf(
          UnauthorizedException,
        )
        expect(prisma.$transaction).not.toHaveBeenCalled()
      },
    )

    it.each([
      ['unknown', null],
      ['used', validCode({ usedAt: new Date() })],
      ['revoked', validCode({ revokedAt: new Date() })],
      ['expired', validCode({ expiresAt: new Date(Date.now() - 1000) })],
    ])('gives the same 400 for a %s code', async (_n, row) => {
      prisma.claimCode.findUnique.mockResolvedValue(row)
      await expect(service.claim(dto)).rejects.toThrow(
        new BadRequestException('Invalid or expired code'),
      )
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('400s when a concurrent claim won the race (updateMany count !== 1)', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(null)
      tx.claimCode.updateMany.mockResolvedValue({ count: 0 })
      await expect(service.claim(dto)).rejects.toThrow(
        'Invalid or expired code',
      )
      expect(tx.businessMembership.create).not.toHaveBeenCalled()
      expect(sessions.start).not.toHaveBeenCalled()
    })

    it.each(['ACTIVE', 'SUSPENDED'])(
      '409s without consuming the code when the user is already a member (%s)',
      async (status) => {
        prisma.claimCode.findUnique.mockResolvedValue(validCode())
        prisma.user.findUnique.mockResolvedValue(owner())
        tx.businessMembership.findUnique.mockResolvedValue({ status })
        await expect(service.claim(dto)).rejects.toThrow(
          new ConflictException('Already an owner of this place'),
        )
        expect(tx.businessMembership.findUnique).toHaveBeenCalledWith({
          where: { businessId_userId: { businessId: 'b1', userId: 'o1' } },
          select: { status: true },
        })
        expect(tx.claimCode.updateMany).not.toHaveBeenCalled()
        expect(tx.businessMembership.create).not.toHaveBeenCalled()
        expect(sessions.start).not.toHaveBeenCalled()
      },
    )

    it('409s without consuming the code when the business already has 3 card-created members', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(null)
      cardMembers = 3
      await expect(service.claim(dto)).rejects.toThrow(
        new ConflictException(
          'This place already has the maximum number of owners',
        ),
      )
      expect(tx.businessMembership.count).toHaveBeenCalledWith({
        where: { businessId: 'b1', status: 'ACTIVE', source: { in: ['CARD', 'MIGRATION'] } },
      })
      expect(tx.claimCode.updateMany).not.toHaveBeenCalled()
      expect(tx.businessMembership.create).not.toHaveBeenCalled()
    })

    it('accepts the third card member (2 existing)', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(null)
      cardMembers = 2
      owners = 1
      await service.claim(dto)
      expect(tx.businessMembership.create).toHaveBeenCalledTimes(1)
      expect(joined().role).toBe('ADMIN')
    })

    it('locks the place, then its business, before counting, and consumes the code only after the checks', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(null)
      await service.claim(dto)
      const sql = (i: number) => (tx.$executeRaw.mock.calls[i][0] as string[]).join('?')
      expect(sql(0)).toMatch(/FROM "Place" WHERE id = \? FOR UPDATE/)
      expect(tx.$executeRaw.mock.calls[0][1]).toBe('p1')
      expect(sql(1)).toMatch(/FROM "Business" WHERE id = \? FOR UPDATE/)
      expect(tx.$executeRaw.mock.calls[1][1]).toBe('b1')
      const lock = tx.$executeRaw.mock.invocationCallOrder[1]
      const count = tx.businessMembership.count.mock.invocationCallOrder[0]
      expect(lock).toBeLessThan(count)
      expect(count).toBeLessThan(tx.claimCode.updateMany.mock.invocationCallOrder[0])
      expect(tx.claimCode.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        tx.businessMembership.create.mock.invocationCallOrder[0],
      )
    })

    it('409s already-owner when the unique (businessId, userId) index catches a duplicate', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(owner())
      tx.businessMembership.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      )
      await expect(service.claim(dto)).rejects.toThrow(
        new ConflictException('Already an owner of this place'),
      )
      expect(sessions.start).not.toHaveBeenCalled()
    })

    it('409s, not 500, when the same new phone is registered concurrently (unique index)', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(null)
      tx.user.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      )
      await expect(service.claim(dto)).rejects.toBeInstanceOf(ConflictException)
      expect(sessions.start).not.toHaveBeenCalled()
    })

    it('400s on a malformed code or phone before touching the database', async () => {
      await expect(service.claim({ ...dto, code: 'nope' })).rejects.toThrow(
        'Invalid code',
      )
      await expect(service.claim({ ...dto, phone: '123' })).rejects.toThrow(
        'Invalid phone number',
      )
      expect(prisma.claimCode.findUnique).not.toHaveBeenCalled()
    })
  })

  describe('acceptInvite', () => {
    const invite = (over = {}) => ({
      id: 'i1',
      businessId: 'b1',
      role: 'EDITOR',
      placeIds: ['p1'],
      usedAt: null,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 86_400_000),
      ...over,
    })

    it("joins with the invite's role and branches, consuming it, and signs the member in", async () => {
      prisma.businessInvite.findUnique.mockResolvedValue(invite())
      prisma.user.findUnique.mockResolvedValue(null)
      const res = await service.acceptInvite(dto)
      expect(prisma.businessInvite.findUnique).toHaveBeenCalledWith({
        where: { codeHash: hashClaimCode(CODE) },
      })
      expect((tx.$executeRaw.mock.calls[0][0] as string[]).join('?')).toMatch(/FROM "Business" WHERE id = \? FOR UPDATE/)
      expect(tx.businessInvite.updateMany.mock.calls[0][0]).toMatchObject({
        where: { id: 'i1', usedAt: null, revokedAt: null },
        data: { usedById: 'new1' },
      })
      expect(tx.businessMembership.create.mock.calls[0][0].data).toEqual({
        businessId: 'b1',
        userId: 'new1',
        role: 'EDITOR',
        source: 'INVITE',
        status: 'ACTIVE',
        branches: { create: [{ placeId: 'p1' }] },
      })
      expect(res.data.accessToken).toBe('signed-token')
    })

    it('drops branches deleted since the invite was made', async () => {
      prisma.businessInvite.findUnique.mockResolvedValue(invite({ placeIds: ['p1', 'gone'] }))
      prisma.user.findUnique.mockResolvedValue(null)
      await service.acceptInvite(dto)
      expect(tx.businessMembership.create.mock.calls[0][0].data.branches).toEqual({
        create: [{ placeId: 'p1' }],
      })
    })

    it('refuses an invite whose only branches are gone', async () => {
      prisma.businessInvite.findUnique.mockResolvedValue(invite({ placeIds: ['gone'] }))
      prisma.user.findUnique.mockResolvedValue(null)
      await expect(service.acceptInvite(dto)).rejects.toThrow('Invalid or expired code')
      expect(tx.businessMembership.create).not.toHaveBeenCalled()
    })

    it.each([
      ['unknown', null],
      ['used', invite({ usedAt: new Date() })],
      ['revoked', invite({ revokedAt: new Date() })],
      ['expired', invite({ expiresAt: new Date(Date.now() - 1000) })],
    ])('gives the same 400 for a %s invite', async (_n, row) => {
      prisma.businessInvite.findUnique.mockResolvedValue(row)
      await expect(service.acceptInvite(dto)).rejects.toThrow(
        new BadRequestException('Invalid or expired code'),
      )
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('409s without consuming the invite for an existing member', async () => {
      prisma.businessInvite.findUnique.mockResolvedValue(invite())
      prisma.user.findUnique.mockResolvedValue(owner())
      tx.businessMembership.findUnique.mockResolvedValue({ status: 'ACTIVE' })
      await expect(service.acceptInvite(dto)).rejects.toThrow(
        new ConflictException('Already a member of this business'),
      )
      expect(tx.businessInvite.updateMany).not.toHaveBeenCalled()
    })

    it('400s when a concurrent accept used it first', async () => {
      prisma.businessInvite.findUnique.mockResolvedValue(invite())
      prisma.user.findUnique.mockResolvedValue(null)
      tx.businessInvite.updateMany.mockResolvedValue({ count: 0 })
      await expect(service.acceptInvite(dto)).rejects.toThrow('Invalid or expired code')
      expect(tx.businessMembership.create).not.toHaveBeenCalled()
    })

    it('401s for a staff phone, and a wrong password, without touching the invite', async () => {
      prisma.businessInvite.findUnique.mockResolvedValue(invite())
      prisma.user.findUnique.mockResolvedValue(owner({ role: UserRole.ADMIN }))
      await expect(service.acceptInvite(dto)).rejects.toBeInstanceOf(UnauthorizedException)
      prisma.user.findUnique.mockResolvedValue(owner())
      await expect(service.acceptInvite({ ...dto, password: 'wrong-password' })).rejects.toBeInstanceOf(
        UnauthorizedException,
      )
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })
  })
})
