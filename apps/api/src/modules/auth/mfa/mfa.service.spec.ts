import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { UserRole } from '@prisma/client'
import { randomBytes } from 'node:crypto'
import { hashBackupCode, normalizeBackupCode } from './backup-codes'
import { MFA_LOCK_MS, MFA_MAX_FAILURES, MfaService } from './mfa.service'
import { open, parseMfaKey } from './secret-box'
import { totpAt, totpStep } from './totp'

const NOW = new Date('2026-12-10T12:00:00Z')
const later = (ms: number) => new Date(NOW.getTime() + ms)
const KEY = randomBytes(32).toString('hex')
const JWT_SECRET = 'test-jwt-secret'

type Factor = {
  userId: string
  secret: string
  enabledAt: Date | null
  lastStep: number | null
  failures: number
  lockedUntil: Date | null
}
type Code = { userId: string; codeHash: string; usedAt: Date | null }

/** Just enough of Prisma for MfaService, kept in memory. */
function fakePrisma() {
  const factors = new Map<string, Factor>()
  let codes: Code[] = []
  const sessions = { updateMany: jest.fn().mockResolvedValue({ count: 1 }) }
  const auditEvent = { create: jest.fn().mockResolvedValue({}) }
  const mfaFactor = {
    findUnique: jest.fn(async ({ where, select }: { where: { userId: string }; select?: Record<string, unknown> }) => {
      const f = factors.get(where.userId)
      if (!f) return null
      if (select?._count) {
        return { ...f, _count: { backupCodes: codes.filter((c) => c.userId === f.userId && !c.usedAt).length } }
      }
      return { ...f }
    }),
    upsert: jest.fn(async ({ where, create, update }: { where: { userId: string }; create: Factor; update: Partial<Factor> }) => {
      const f = factors.get(where.userId)
      factors.set(where.userId, f ? { ...f, ...update } : { ...create })
    }),
    update: jest.fn(async ({ where, data }: { where: { userId: string }; data: Record<string, unknown> }) => {
      const f = factors.get(where.userId)!
      for (const [k, v] of Object.entries(data)) {
        ;(f as Record<string, unknown>)[k] =
          v && typeof v === 'object' && 'increment' in v ? (f as unknown as Record<string, number>)[k] + (v as { increment: number }).increment : v
      }
      return { ...f }
    }),
    updateMany: jest.fn(async ({ where, data }: { where: { userId: string }; data: Partial<Factor> }) => {
      const f = factors.get(where.userId)
      // The only updateMany: move lastStep forward.
      const step = data.lastStep as number
      if (!f || (f.lastStep !== null && f.lastStep >= step)) return { count: 0 }
      Object.assign(f, data)
      return { count: 1 }
    }),
    delete: jest.fn(async ({ where }: { where: { userId: string } }) => {
      factors.delete(where.userId)
      codes = codes.filter((c) => c.userId !== where.userId)
    }),
  }
  const mfaBackupCode = {
    deleteMany: jest.fn(async ({ where }: { where: { userId: string } }) => {
      codes = codes.filter((c) => c.userId !== where.userId)
    }),
    createMany: jest.fn(async ({ data }: { data: Omit<Code, 'usedAt'>[] }) => {
      codes.push(...data.map((d) => ({ ...d, usedAt: null })))
    }),
    updateMany: jest.fn(async ({ where, data }: { where: Code; data: { usedAt: Date } }) => {
      const c = codes.find((x) => x.userId === where.userId && x.codeHash === where.codeHash && !x.usedAt)
      if (!c) return { count: 0 }
      c.usedAt = data.usedAt
      return { count: 1 }
    }),
  }
  const tx = { mfaFactor, mfaBackupCode, session: sessions, auditEvent }
  const prisma = { ...tx, $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)) }
  return { prisma, factors, codes: () => codes, sessions, auditEvent }
}

function setup(env: Record<string, string | undefined> = { MFA_KEY: KEY }) {
  const db = fakePrisma()
  const jwt = new JwtService({ secret: JWT_SECRET })
  const config = {
    get: (k: string) => env[k],
    getOrThrow: (k: string) => (k === 'JWT_SECRET' ? JWT_SECRET : env[k]),
  }
  const service = new MfaService(db.prisma as never, jwt, config as never)
  return { ...db, jwt, service }
}

const admin = { id: 'a1', email: 'admin@example.com' }
/** The current code for a factor, `steps` steps from NOW. */
const codeFor = (factors: Map<string, Factor>, userId: string, steps = 0, now = NOW) =>
  totpAt(open(parseMfaKey(KEY)!, factors.get(userId)!.secret), totpStep(now) + steps)

async function enrolled(s: ReturnType<typeof setup>) {
  await s.service.setup(admin)
  const { backupCodes } = await s.service.enable(admin.id, codeFor(s.factors, admin.id), { now: NOW })
  return backupCodes
}

describe('MfaService setup and enable', () => {
  it('stores the secret sealed, not plain, and returns it once for the QR code', async () => {
    const s = setup()
    const res = await s.service.setup(admin)
    expect(res.otpauthUri).toContain(`secret=${res.secret}`)
    expect(s.factors.get('a1')!.secret).not.toContain(res.secret)
    expect(s.factors.get('a1')!.enabledAt).toBeNull()
  })

  it('refuses setup without MFA_KEY (503)', async () => {
    const s = setup({})
    await expect(s.service.setup(admin)).rejects.toBeInstanceOf(ServiceUnavailableException)
  })

  it('enables on a correct code: 8 hashed backup codes, other sessions end, this one counts as checked', async () => {
    const s = setup()
    await s.service.setup(admin)
    const { backupCodes } = await s.service.enable('a1', codeFor(s.factors, 'a1'), { sessionId: 'sess1', now: NOW })
    expect(backupCodes).toHaveLength(8)
    expect(s.factors.get('a1')!.enabledAt).toEqual(NOW)
    expect(s.codes().map((c) => c.codeHash)).toEqual(backupCodes.map((c) => hashBackupCode('a1', normalizeBackupCode(c)!)))
    expect(s.sessions.updateMany).toHaveBeenCalledWith({ where: { id: 'sess1', userId: 'a1' }, data: { mfaAt: NOW } })
    expect(s.sessions.updateMany).toHaveBeenCalledWith({
      where: { userId: 'a1', revokedAt: null, id: { not: 'sess1' } },
      data: { revokedAt: NOW, revokeReason: 'mfa_enabled' },
    })
    expect(s.auditEvent.create.mock.calls[0][0].data).toMatchObject({ action: 'mfa.enabled', entityId: 'a1' })
  })

  it('ends every session when enabled during sign-in (no current session)', async () => {
    const s = setup()
    await enrolled(s)
    expect(s.sessions.updateMany).toHaveBeenCalledWith({
      where: { userId: 'a1', revokedAt: null },
      data: { revokedAt: NOW, revokeReason: 'mfa_enabled' },
    })
  })

  it('does not enable on a wrong code, nor take a backup code before there are any', async () => {
    const s = setup()
    await s.service.setup(admin)
    // 400, not 401: the admin web reads a 401 as "session over".
    await expect(s.service.enable('a1', '000000', { now: NOW })).rejects.toBeInstanceOf(BadRequestException)
    await expect(s.service.enable('a1', 'abcde-fghjk', { now: NOW })).rejects.toBeInstanceOf(BadRequestException)
    expect(s.factors.get('a1')!.enabledAt).toBeNull()
  })

  it('refuses to enable before setup, and to set up or enable again once on', async () => {
    const s = setup()
    await expect(s.service.enable('a1', '123456', { now: NOW })).rejects.toBeInstanceOf(BadRequestException)
    await enrolled(s)
    await expect(s.service.setup(admin)).rejects.toBeInstanceOf(ConflictException)
    await expect(s.service.enable('a1', '123456', { now: NOW })).rejects.toBeInstanceOf(ConflictException)
  })
})

describe('MfaService code checks', () => {
  it('accepts a code once: the same code again is refused (replay)', async () => {
    const s = setup()
    await enrolled(s)
    const next = codeFor(s.factors, 'a1', 1)
    await s.service.verifyLogin('a1', next, NOW)
    await expect(s.service.verifyLogin('a1', next, NOW)).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('refuses a code from a step at or before the one used to enable', async () => {
    const s = setup()
    await enrolled(s)
    await expect(s.service.verifyLogin('a1', codeFor(s.factors, 'a1', -1), NOW)).rejects.toBeInstanceOf(
      UnauthorizedException,
    )
  })

  it('accepts each backup code once, typed loosely', async () => {
    const s = setup()
    const [first] = await enrolled(s)
    await s.service.verifyLogin('a1', ` ${first.toUpperCase().replace('-', ' ')} `, NOW)
    await expect(s.service.verifyLogin('a1', first, NOW)).rejects.toBeInstanceOf(UnauthorizedException)
    expect((await s.service.status('a1')).backupCodesLeft).toBe(7)
  })

  it(`locks code entry for a while after ${MFA_MAX_FAILURES} wrong codes, even for a right one`, async () => {
    const s = setup()
    await enrolled(s)
    for (let i = 0; i < MFA_MAX_FAILURES; i++) {
      await expect(s.service.verifyLogin('a1', '000000', NOW)).rejects.toBeInstanceOf(UnauthorizedException)
    }
    const err = await s.service.verifyLogin('a1', codeFor(s.factors, 'a1', 1), NOW).catch((e) => e)
    expect(err).toBeInstanceOf(HttpException)
    expect((err as HttpException).getStatus()).toBe(429)
    // After the lock, a right code works and the count starts over.
    const after = later(MFA_LOCK_MS + 1)
    await s.service.verifyLogin('a1', codeFor(s.factors, 'a1', 0, after), after)
    expect(s.factors.get('a1')).toMatchObject({ failures: 0, lockedUntil: null })
  })

  it('a right code resets the wrong-code count', async () => {
    const s = setup()
    await enrolled(s)
    await expect(s.service.verifyLogin('a1', '000000', NOW)).rejects.toThrow()
    expect(s.factors.get('a1')!.failures).toBe(1)
    await s.service.verifyLogin('a1', codeFor(s.factors, 'a1', 1), NOW)
    expect(s.factors.get('a1')!.failures).toBe(0)
  })

  it('treats sign-in for an account without an active factor as an expired step', async () => {
    const s = setup()
    await expect(s.service.verifyLogin('a1', '123456', NOW)).rejects.toThrow('Sign-in step expired')
  })
})

describe('MfaService sign-in step and challenge', () => {
  it('asks enrolled accounts for a code, and un-enrolled ADMINs to enrol only when required', async () => {
    const s = setup()
    expect(await s.service.loginStep({ id: 'a1', role: UserRole.ADMIN })).toBeNull()
    await s.service.setup(admin)
    expect(await s.service.loginStep({ id: 'a1', role: UserRole.ADMIN })).toBeNull() // setup alone is not on
    await s.service.enable('a1', codeFor(s.factors, 'a1'), { now: NOW })
    expect(await s.service.loginStep({ id: 'a1', role: UserRole.ADMIN })).toBe('verify')

    const saved = process.env.MFA_REQUIRED
    process.env.MFA_REQUIRED = 'on'
    try {
      expect(await s.service.loginStep({ id: 'a2', role: UserRole.ADMIN })).toBe('enroll')
      expect(await s.service.loginStep({ id: 'd1', role: UserRole.DATA_ENTRY })).toBeNull()
    } finally {
      if (saved === undefined) delete process.env.MFA_REQUIRED
      else process.env.MFA_REQUIRED = saved
    }
  })

  it('reads back its own challenge for the right purpose only', async () => {
    const s = setup()
    const { mfaToken, mfa } = await s.service.challenge('a1', 'verify', NOW)
    expect(mfa).toBe('verify')
    expect(await s.service.readChallenge(mfaToken, ['verify'])).toBe('a1')
    await expect(s.service.readChallenge(mfaToken, ['enroll'])).rejects.toBeInstanceOf(UnauthorizedException)
    await expect(s.service.readChallenge('nonsense', ['verify'])).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('signs challenges with a key other than JWT_SECRET, so one never passes as an access token', async () => {
    const s = setup()
    const { mfaToken } = await s.service.challenge('a1', 'verify', NOW)
    await expect(s.jwt.verifyAsync(mfaToken)).rejects.toThrow()
    // And an access token is not a challenge.
    const access = await s.jwt.signAsync({ sub: 'a1', purpose: 'verify' }, { audience: 'mfa-challenge' })
    await expect(s.service.readChallenge(access, ['verify'])).rejects.toBeInstanceOf(UnauthorizedException)
  })
})

describe('MfaService settings', () => {
  it('reports status', async () => {
    const s = setup()
    expect(await s.service.status('a1')).toEqual({ enabled: false, enabledAt: null, backupCodesLeft: 0, required: false })
    await enrolled(s)
    expect(await s.service.status('a1')).toEqual({
      enabled: true,
      enabledAt: NOW.toISOString(),
      backupCodesLeft: 8,
      required: false,
    })
  })

  it('replaces backup codes after a correct code; the old ones stop working', async () => {
    const s = setup()
    const old = await enrolled(s)
    const { backupCodes } = await s.service.regenerateBackupCodes('a1', codeFor(s.factors, 'a1', 1), NOW)
    expect(backupCodes).toHaveLength(8)
    await expect(s.service.verifyLogin('a1', old[0], NOW)).rejects.toBeInstanceOf(UnauthorizedException)
    await s.service.verifyLogin('a1', backupCodes[0], NOW)
  })

  it('turns off after a correct code, removing the secret and codes', async () => {
    const s = setup()
    await enrolled(s)
    await s.service.disable('a1', codeFor(s.factors, 'a1', 1), NOW)
    expect(s.factors.has('a1')).toBe(false)
    expect(s.codes()).toHaveLength(0)
    expect(s.auditEvent.create.mock.calls.at(-1)![0].data).toMatchObject({ action: 'mfa.disabled' })
  })

  it('does not turn off on a wrong code, nor at all while required', async () => {
    const s = setup()
    await enrolled(s)
    await expect(s.service.disable('a1', '000000', NOW)).rejects.toBeInstanceOf(BadRequestException)
    const saved = process.env.MFA_REQUIRED
    process.env.MFA_REQUIRED = 'on'
    try {
      await expect(s.service.disable('a1', codeFor(s.factors, 'a1', 1), NOW)).rejects.toBeInstanceOf(ForbiddenException)
    } finally {
      if (saved === undefined) delete process.env.MFA_REQUIRED
      else process.env.MFA_REQUIRED = saved
    }
    expect(s.factors.has('a1')).toBe(true)
  })
})
