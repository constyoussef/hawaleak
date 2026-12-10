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
import { hashClaimCode } from '../claims/claim-code'
import { AuthService } from './auth.service'
import { SessionsService } from './sessions.service'

const PHONE = '+201012345678'
const CODE = 'ABCD2345'

describe('AuthService owner flows', () => {
  let service: AuthService
  let hash: string
  const tx = {
    user: { create: jest.fn() },
    claimCode: { updateMany: jest.fn() },
    placeOwner: { findUnique: jest.fn(), count: jest.fn(), create: jest.fn() },
    $executeRaw: jest.fn(),
  }
  const prisma = {
    user: { findUnique: jest.fn() },
    claimCode: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  }
  const sessions = {
    start: jest.fn().mockResolvedValue({ accessToken: 'signed-token' }),
  }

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
    tx.placeOwner.findUnique.mockResolvedValue(null)
    tx.placeOwner.count.mockResolvedValue(0)
    tx.placeOwner.create.mockResolvedValue({})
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

  describe('claim', () => {
    it('creates an owner for a new phone, consuming the code and adding the owner in one transaction', async () => {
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
      expect(tx.placeOwner.create).toHaveBeenCalledWith({
        data: { placeId: 'p1', userId: 'new1', claimCodeId: 'c1' },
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

    it('adds this place to an existing owner of another place who proves the password', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(owner())
      await service.claim(dto)
      expect(tx.user.create).not.toHaveBeenCalled()
      expect(tx.placeOwner.create).toHaveBeenCalledWith({
        data: { placeId: 'p1', userId: 'o1', claimCodeId: 'c1' },
      })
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
      expect(tx.placeOwner.create).not.toHaveBeenCalled()
      expect(sessions.start).not.toHaveBeenCalled()
    })

    it('409s without consuming the code when the user already owns the place', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(owner())
      tx.placeOwner.findUnique.mockResolvedValue({ id: 'po1' })
      await expect(service.claim(dto)).rejects.toThrow(
        new ConflictException('Already an owner of this place'),
      )
      expect(tx.placeOwner.findUnique).toHaveBeenCalledWith({
        where: { placeId_userId: { placeId: 'p1', userId: 'o1' } },
        select: { id: true },
      })
      expect(tx.claimCode.updateMany).not.toHaveBeenCalled()
      expect(tx.placeOwner.create).not.toHaveBeenCalled()
      expect(sessions.start).not.toHaveBeenCalled()
    })

    it('409s without consuming the code when the place already has 3 owners', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(null)
      tx.placeOwner.count.mockResolvedValue(3)
      await expect(service.claim(dto)).rejects.toThrow(
        new ConflictException(
          'This place already has the maximum number of owners',
        ),
      )
      expect(tx.placeOwner.count).toHaveBeenCalledWith({
        where: { placeId: 'p1' },
      })
      expect(tx.claimCode.updateMany).not.toHaveBeenCalled()
      expect(tx.placeOwner.create).not.toHaveBeenCalled()
    })

    it('accepts the third owner (2 existing)', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(null)
      tx.placeOwner.count.mockResolvedValue(2)
      await service.claim(dto)
      expect(tx.placeOwner.create).toHaveBeenCalledTimes(1)
    })

    it('locks the place row before counting owners, and consumes the code only after the checks', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(null)
      await service.claim(dto)
      const lock = tx.$executeRaw.mock.invocationCallOrder[0]
      const strings = tx.$executeRaw.mock.calls[0][0] as string[]
      expect(strings.join('?')).toMatch(/FROM "Place" WHERE id = \? FOR UPDATE/)
      expect(tx.$executeRaw.mock.calls[0][1]).toBe('p1')
      expect(lock).toBeLessThan(tx.placeOwner.count.mock.invocationCallOrder[0])
      expect(tx.placeOwner.count.mock.invocationCallOrder[0]).toBeLessThan(
        tx.claimCode.updateMany.mock.invocationCallOrder[0],
      )
      expect(tx.claimCode.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        tx.placeOwner.create.mock.invocationCallOrder[0],
      )
    })

    it('409s already-owner when the unique (placeId, userId) index catches a duplicate', async () => {
      prisma.claimCode.findUnique.mockResolvedValue(validCode())
      prisma.user.findUnique.mockResolvedValue(owner())
      tx.placeOwner.create.mockRejectedValue(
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
})
