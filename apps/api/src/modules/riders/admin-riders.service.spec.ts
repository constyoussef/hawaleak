import { ConflictException, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { AdminRidersService } from './admin-riders.service'
import { generateOneTimePassword } from './one-time-password'

const NOW = new Date('2026-12-12T10:00:00Z')
const profile = (over: Record<string, unknown> = {}) => ({
  id: 'r1', userId: 'u1', displayName: 'Omar', status: 'ACTIVE', available: false, availableChangedAt: null,
  mustChangePassword: true, createdAt: NOW, user: { phone: '+201012345678' }, ...over,
})

describe('generateOneTimePassword', () => {
  it('is 12 characters from the unambiguous alphabet and differs per call', () => {
    const a = generateOneTimePassword()
    expect(a).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/)
    expect(generateOneTimePassword()).not.toBe(a)
  })
})

describe('AdminRidersService', () => {
  const tx = {
    user: { create: jest.fn(), update: jest.fn() },
    riderProfile: { create: jest.fn(), update: jest.fn() },
    auditEvent: { create: jest.fn() },
  }
  const prisma = {
    user: { findUnique: jest.fn() },
    riderProfile: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    deliveryTask: { findMany: jest.fn() },
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  }
  const sessions = { revokeAll: jest.fn() }
  const riders = { suspend: jest.fn() }
  const service = new AdminRidersService(prisma as never, sessions as never, riders as never)

  beforeEach(() => {
    jest.resetAllMocks()
    prisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx))
    prisma.deliveryTask.findMany.mockResolvedValue([])
    sessions.revokeAll.mockResolvedValue(1)
  })

  describe('create', () => {
    it('makes an ACTIVE rider with a one-time password that is stored only as a hash', async () => {
      prisma.user.findUnique.mockResolvedValue(null)
      tx.user.create.mockResolvedValue({ id: 'u1' })
      tx.riderProfile.create.mockResolvedValue(profile())
      const res = await service.create({ phone: '01012345678', displayName: ' Omar ' }, 'admin1')

      const stored = tx.user.create.mock.calls[0][0].data
      expect(stored.phone).toBe('+201012345678')
      expect(stored.role).toBe('USER')
      expect(stored.password).not.toBe(res.data.oneTimePassword)
      expect(await bcrypt.compare(res.data.oneTimePassword, stored.password)).toBe(true)
      expect(tx.riderProfile.create.mock.calls[0][0].data).toMatchObject({
        status: 'ACTIVE', mustChangePassword: true, createdById: 'admin1', displayName: 'Omar',
      })
      expect(res.data.rider).toMatchObject({ id: 'r1', phone: '+201012345678', status: 'ACTIVE', activeTaskId: null })
      // The plain password appears nowhere but the response: not in the audit row, not in the profile write.
      const everyWrite = JSON.stringify([tx.auditEvent.create.mock.calls, tx.riderProfile.create.mock.calls])
      expect(everyWrite).not.toContain(res.data.oneTimePassword)
      expect(tx.auditEvent.create.mock.calls[0][0].data).toMatchObject({ action: 'rider.created', actorId: 'admin1', entityType: 'RiderProfile', entityId: 'r1' })
    })

    it.each(['staff', 'owner', 'user'])('refuses a phone that already has a %s account with 409', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'x' })
      await expect(service.create({ phone: '01012345678', displayName: 'Omar' }, 'a')).rejects.toBeInstanceOf(ConflictException)
      expect(tx.user.create).not.toHaveBeenCalled()
    })

    it('turns a unique violation from a concurrent create into the same 409', async () => {
      prisma.user.findUnique.mockResolvedValue(null)
      prisma.$transaction.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }))
      await expect(service.create({ phone: '01012345678', displayName: 'Omar' }, 'a')).rejects.toBeInstanceOf(ConflictException)
    })
  })

  describe('activate', () => {
    it('activates a suspended rider and audits it', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue(profile({ status: 'SUSPENDED' }))
      await service.activate('r1', 'admin1')
      expect(tx.riderProfile.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { status: 'ACTIVE' } })
      expect(tx.auditEvent.create.mock.calls[0][0].data).toMatchObject({ action: 'rider.activated', actorId: 'admin1' })
    })

    it('does nothing (no audit) for an already ACTIVE rider', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue(profile())
      await service.activate('r1', 'admin1')
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('404s for an unknown rider', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue(null)
      await expect(service.activate('nope', 'a')).rejects.toBeInstanceOf(NotFoundException)
    })

    it('refuses a DELETED rider with 409 RIDER_DELETED', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue(profile({ status: 'DELETED', deletedAt: NOW }))
      await expect(service.activate('r1', 'admin1')).rejects.toMatchObject({
        status: 409,
        response: { code: 'RIDER_DELETED' },
      })
    })
  })

  describe('suspend', () => {
    it('delegates to RidersService.suspend with the actor and reason', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue(profile({ status: 'SUSPENDED' }))
      const res = await service.suspend('r1', 'admin1', ' left the job ')
      expect(riders.suspend).toHaveBeenCalledWith('r1', 'admin1', 'left the job')
      expect(res.data.status).toBe('SUSPENDED')
    })
  })

  describe('resetPassword', () => {
    it('sets a new hashed one-time password, requires a change, ends sessions, audits without the password', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue(profile({ mustChangePassword: false }))
      const res = await service.resetPassword('r1', 'admin1')
      const hash = tx.user.update.mock.calls[0][0].data.password as string
      expect(hash).not.toBe(res.data.oneTimePassword)
      expect(await bcrypt.compare(res.data.oneTimePassword, hash)).toBe(true)
      expect(tx.riderProfile.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { mustChangePassword: true } })
      expect(sessions.revokeAll).toHaveBeenCalledWith('u1', 'rider_password_reset')
      expect(tx.auditEvent.create.mock.calls[0][0].data).toMatchObject({ action: 'rider.password_reset', actorId: 'admin1' })
      expect(JSON.stringify(tx.auditEvent.create.mock.calls)).not.toContain(res.data.oneTimePassword)
    })

    it('refuses a DELETED rider with 409 RIDER_DELETED', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue(profile({ status: 'DELETED', deletedAt: NOW }))
      await expect(service.resetPassword('r1', 'admin1')).rejects.toMatchObject({
        status: 409,
        response: { code: 'RIDER_DELETED' },
      })
      expect(sessions.revokeAll).not.toHaveBeenCalled()
    })
  })

  describe('list', () => {
    it('filters by status and availability, paginates, and shows each rider active task', async () => {
      prisma.riderProfile.findMany.mockResolvedValue([profile(), profile({ id: 'r2', userId: 'u2' })])
      prisma.riderProfile.count.mockResolvedValue(2)
      prisma.deliveryTask.findMany.mockResolvedValue([{ id: 't9', riderId: 'r2' }])
      const res = await service.list({ status: 'ACTIVE', available: true, page: 2, pageSize: 10 })
      expect(prisma.riderProfile.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { status: 'ACTIVE', available: true }, skip: 10, take: 10,
      }))
      expect(res.items.map((r) => r.activeTaskId)).toEqual([null, 't9'])
      expect(res).toMatchObject({ total: 2, page: 2, pageSize: 10 })
      expect(JSON.stringify(res)).not.toContain('password')
    })
  })
})
