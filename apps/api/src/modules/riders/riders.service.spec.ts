import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common'
import { UserRole } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { clientContext } from '../auth/client-context'
import { RidersService } from './riders.service'

const PHONE = '+201012345678'

describe('RidersService', () => {
  let hash: string
  beforeAll(() => {
    hash = bcrypt.hashSync('correct-horse', 4)
  })

  const tx = {
    user: { update: jest.fn() },
    riderProfile: { update: jest.fn() },
    auditEvent: { create: jest.fn() },
  }
  const prisma = {
    user: { findUnique: jest.fn() },
    riderProfile: { findUnique: jest.fn() },
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  }
  const sessions = {
    start: jest.fn(),
    revokeAll: jest.fn(),
    revokeOthers: jest.fn(),
  }
  const service = new RidersService(prisma as never, sessions as never)

  beforeEach(() => {
    jest.clearAllMocks()
    sessions.start.mockResolvedValue({ accessToken: 'tok', refreshToken: 'ref' })
    sessions.revokeAll.mockResolvedValue(2)
  })

  const account = (profile: Record<string, unknown> | null, over = {}) => ({
    id: 'u1', role: UserRole.USER, email: null, phone: PHONE, password: hash,
    riderProfile: profile === null ? null : { id: 'r1', status: 'ACTIVE', mustChangePassword: true, ...profile },
    ...over,
  })

  describe('login', () => {
    const dto = { phone: '01012345678', password: 'correct-horse' }

    it('signs an ACTIVE rider in with a delivery session, whatever audience the client asked for', async () => {
      prisma.user.findUnique.mockResolvedValue(account({}))
      const client = clientContext({ 'x-client-app': 'admin', 'x-client-supports': 'refresh' })
      const res = await service.login(dto, client)
      expect(prisma.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { phone: PHONE } }))
      expect(sessions.start).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'u1' }),
        'rider',
        expect.objectContaining({ audience: 'delivery', refresh: true }),
      )
      expect(res.data).toMatchObject({ accessToken: 'tok', refreshToken: 'ref', mustChangePassword: true })
      expect(res.data.user).toEqual({ id: 'u1', role: UserRole.USER, email: null, phone: PHONE })
      expect(JSON.stringify(res)).not.toContain(hash)
    })

    it('reports mustChangePassword false once changed', async () => {
      prisma.user.findUnique.mockResolvedValue(account({ mustChangePassword: false }))
      expect((await service.login(dto, clientContext({}))).data.mustChangePassword).toBe(false)
    })

    const refused = async (u: unknown, d = dto) => {
      prisma.user.findUnique.mockResolvedValue(u)
      const err = await service.login(d, clientContext({})).catch((e) => e)
      expect(err).toBeInstanceOf(UnauthorizedException)
      expect(err.message).toBe('Invalid credentials')
      expect(sessions.start).not.toHaveBeenCalled()
    }

    it('gives the same 401 for an unknown phone', () => refused(null))
    it('gives the same 401 for a wrong password', () => refused(account({}), { ...dto, password: 'nope' }))
    it('gives the same 401 for an account with no rider profile', () => refused(account(null)))
    it('gives the same 401 for a PENDING rider', () => refused(account({ status: 'PENDING' })))
    it('gives the same 401 for a SUSPENDED rider, even with the right password', () => refused(account({ status: 'SUSPENDED' })))
    it('gives the same 401 for a DELETED rider or deleted user', () => {
      return Promise.all([
        refused(account({ status: 'DELETED' })),
        refused(account({ deletedAt: new Date() })),
        refused(account({}, { deletedAt: new Date() })),
      ])
    })

    it('rejects a malformed phone like owner login does', async () => {
      await expect(service.login({ phone: 'abc', password: 'x' }, clientContext({}))).rejects.toThrow()
    })
  })

  describe('changePassword', () => {
    const rider = { id: 'r1', userId: 'u1', displayName: 'R', mustChangePassword: true }

    it('sets the new password, clears the gate, audits, and ends the other sessions', async () => {
      prisma.user.findUnique.mockResolvedValue({ password: hash })
      const res = await service.changePassword(rider, { currentPassword: 'correct-horse', newPassword: 'brand-new-pass' }, 's1')
      expect(res).toEqual({ data: { mustChangePassword: false } })
      const newHash = tx.user.update.mock.calls[0][0].data.password as string
      expect(await bcrypt.compare('brand-new-pass', newHash)).toBe(true)
      expect(tx.riderProfile.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { mustChangePassword: false } })
      expect(tx.auditEvent.create.mock.calls[0][0].data).toMatchObject({
        actorId: 'u1', action: 'rider.password_changed', entityType: 'RiderProfile', entityId: 'r1',
      })
      expect(JSON.stringify(tx.auditEvent.create.mock.calls)).not.toContain('brand-new-pass')
      expect(sessions.revokeOthers).toHaveBeenCalledWith('u1', 's1', 'password_changed')
    })

    it('refuses a wrong current password and changes nothing', async () => {
      prisma.user.findUnique.mockResolvedValue({ password: hash })
      await expect(service.changePassword(rider, { currentPassword: 'wrong', newPassword: 'brand-new-pass' }, 's1')).rejects.toThrow(BadRequestException)
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })

    it('refuses reusing the current password', async () => {
      prisma.user.findUnique.mockResolvedValue({ password: hash })
      await expect(service.changePassword(rider, { currentPassword: 'correct-horse', newPassword: 'correct-horse' }, 's1')).rejects.toThrow(BadRequestException)
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })
  })

  describe('suspend', () => {
    it('sets SUSPENDED, audits it and revokes every session of the rider', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue({ id: 'r1', userId: 'u1', status: 'ACTIVE' })
      const res = await service.suspend('r1', 'admin1', 'left the team')
      expect(tx.riderProfile.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { status: 'SUSPENDED' } })
      expect(tx.auditEvent.create.mock.calls[0][0].data).toMatchObject({
        actorId: 'admin1',
        actorDomain: 'platform',
        action: 'rider.suspended',
        entityType: 'RiderProfile',
        entityId: 'r1',
        before: { status: 'ACTIVE' },
        after: { status: 'SUSPENDED' },
        reason: 'left the team',
      })
      expect(sessions.revokeAll).toHaveBeenCalledWith('u1', 'rider_suspended')
      expect(res.data).toEqual({ status: 'SUSPENDED', sessionsRevoked: 2 })
    })

    it('is safe to repeat: no second audit row, but sessions are revoked again', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue({ id: 'r1', userId: 'u1', status: 'SUSPENDED' })
      await service.suspend('r1', 'admin1')
      expect(tx.auditEvent.create).not.toHaveBeenCalled()
      expect(sessions.revokeAll).toHaveBeenCalledWith('u1', 'rider_suspended')
    })

    it('refuses a DELETED rider with 409 RIDER_DELETED', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue({ id: 'r1', userId: 'u1', status: 'DELETED', deletedAt: new Date() })
      await expect(service.suspend('r1', 'admin1')).rejects.toMatchObject({
        status: 409,
        response: { code: 'RIDER_DELETED' },
      })
      expect(sessions.revokeAll).not.toHaveBeenCalled()
    })

    it('404s an unknown rider', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue(null)
      await expect(service.suspend('nope', 'admin1')).rejects.toThrow(NotFoundException)
      expect(sessions.revokeAll).not.toHaveBeenCalled()
    })
  })
})
