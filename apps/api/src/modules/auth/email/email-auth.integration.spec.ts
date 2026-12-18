import { randomUUID } from 'node:crypto'
import { JwtService } from '@nestjs/jwt'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient, UserRole } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { Pool } from 'pg'
import type { PrismaService } from '../../../prisma.service'
import { LoginCodeCleanupJob } from '../../jobs/login-code-cleanup.job'
import { AuthService } from '../auth.service'
import type { ClientContext } from '../client-context'
import type { MfaService } from '../mfa/mfa.service'
import { SessionsService } from '../sessions.service'
import { CODE_TTL_MS, DAILY_CAPS, EmailAuthService, MAX_ATTEMPTS, RESEND_AFTER_SEC } from './email-auth.service'
import { FakeEmailSender } from './email-sender'

/**
 * Email-code sign-in (ADR-075, A2) against a REAL Postgres: the code rules,
 * caps, account creation and linking, staff and deleted accounts refused,
 * and the cleanup job. Runs only when `TEST_DATABASE_URL` is set (a local
 * throwaway database whose name contains "test"); creates and removes only
 * its own rows.
 */
const TEST_URL = process.env.TEST_DATABASE_URL
const REQUIRED = process.env.REQUIRE_INTEGRATION_DB === '1'

function assertSafe(raw: string | undefined): string {
  if (!raw) throw new Error('TEST_DATABASE_URL is not set')
  const url = new URL(raw)
  if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') throw new Error('refusing to run: not localhost')
  if (!/test/i.test(decodeURIComponent(url.pathname.slice(1)))) throw new Error('refusing to run: database name needs "test"')
  if (process.env.DATABASE_URL?.trim() === raw.trim()) throw new Error('refusing to run: equals DATABASE_URL')
  return raw
}

const suite = TEST_URL || REQUIRED ? describe : describe.skip
const APP: ClientContext = { refresh: true, audience: 'app' }
const T0 = new Date('2027-03-01T10:00:00Z')
const later = (ms: number) => new Date(T0.getTime() + ms)

suite('email code sign-in on a real Postgres', () => {
  jest.setTimeout(60_000)
  let prisma: PrismaClient
  let svc: EmailAuthService
  let sender: FakeEmailSender
  let sessions: SessionsService
  let auth: AuthService
  const run = randomUUID().slice(0, 8)
  const mail = (n: string) => `${n}-${run}@Example.com`
  const norm = (e: string) => e.toLowerCase()
  const lastCode = (e: string) => [...sender.sent].reverse().find((m) => m.to === norm(e))!.code
  const wrongOf = (c: string) => (c === '000000' ? '000001' : '000000')
  const fail = (p: Promise<unknown>) =>
    p.then(
      () => null,
      (e) => ({ status: e.status as number, code: e.response?.code as string | undefined, message: e.response?.message as string | undefined }),
    )

  beforeAll(async () => {
    const url = assertSafe(TEST_URL)
    prisma = new PrismaClient({ adapter: new PrismaPg(new Pool({ connectionString: url, max: 4 })) })
    const db = prisma as unknown as PrismaService
    const config = { get: (k: string, d?: unknown) => (k === 'AUTH_CODE_SECRET' ? undefined : d), getOrThrow: () => 'test-secret' }
    sessions = new SessionsService(db, new JwtService({ secret: 'test-secret' }), config as never)
    sender = new FakeEmailSender({ NODE_ENV: 'test' })
    svc = new EmailAuthService(db, sessions, config as never, sender)
    auth = new AuthService(db, sessions, {} as MfaService)
  })

  afterAll(async () => {
    const emails = { contains: `-${run}@`, mode: 'insensitive' as const }
    await prisma.loginCode.deleteMany({ where: { email: emails } })
    const users = await prisma.user.findMany({ where: { email: emails }, select: { id: true } })
    const ids = users.map((u) => u.id)
    await prisma.session.deleteMany({ where: { userId: { in: ids } } })
    await prisma.auditEvent.deleteMany({ where: { actorId: { in: ids } } })
    await prisma.user.deleteMany({ where: { id: { in: ids } } })
    await prisma.loginCode.deleteMany({ where: { ip: { startsWith: `ip-${run}` } } })
    await prisma.$disconnect()
  })

  it('start answers the same for known and unknown addresses and stores only a hash', async () => {
    const known = mail('known')
    await prisma.user.create({ data: { email: norm(known), role: UserRole.USER } })
    const a = await svc.start(known, 'en', {}, T0)
    const b = await svc.start(mail('nobody'), 'en', {}, T0)
    expect(a).toEqual({ resendAfterSec: RESEND_AFTER_SEC })
    expect(b).toEqual(a)
    const row = await prisma.loginCode.findFirstOrThrow({ where: { email: norm(known) } })
    expect(row.codeHash).toMatch(/^[0-9a-f]{64}$/)
    expect(row.codeHash).not.toContain(lastCode(known))
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBe(CODE_TTL_MS)
    expect(lastCode(known)).toMatch(/^\d{6}$/)
  })

  it('creates a USER on the first right code (isNew), then signs in again (isNew false)', async () => {
    const e = mail('flow')
    await svc.start(`  ${e.toUpperCase()} `, 'ar', {}, T0)
    const first = await svc.verify(e, lastCode(e), APP, later(1000))
    expect(first.data.isNew).toBe(true)
    expect(first.data.accessToken).toBeTruthy()
    expect(first.data.refreshToken).toBeTruthy()
    const decoded = new JwtService({}).decode(first.data.accessToken) as { aud: string; role: string }
    expect(decoded.aud).toBe('app')
    expect(decoded.role).toBe('USER')
    const user = await prisma.user.findUniqueOrThrow({ where: { email: norm(e) }, include: { identities: true } })
    expect(user.password).toBeNull()
    expect(user.emailVerifiedAt).toBeInstanceOf(Date)
    expect(user.identities).toMatchObject([{ provider: 'email', providerUserId: norm(e), emailVerified: true }])
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(1)

    await svc.start(e, 'en', {}, later(2 * 60_000))
    const second = await svc.verify(e, lastCode(e), APP, later(2 * 60_000 + 1000))
    expect(second.data.isNew).toBe(false)
    expect(second.data.user.id).toBe(first.data.user.id)
    expect(await prisma.userIdentity.count({ where: { userId: user.id } })).toBe(1)
  })

  it('a wrong code gives the generic error and counts an attempt; five attempts lock the code', async () => {
    const e = mail('attempts')
    await svc.start(e, 'en', {}, T0)
    const good = lastCode(e)
    const bad = wrongOf(good)
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      expect(await fail(svc.verify(e, bad, APP, later(1000)))).toMatchObject({ status: 400, code: 'INVALID_CODE' })
    }
    const row = await prisma.loginCode.findFirstOrThrow({ where: { email: norm(e) } })
    expect(row.attempts).toBe(MAX_ATTEMPTS)
    // Even the right code no longer works: ask for a new one.
    expect(await fail(svc.verify(e, good, APP, later(2000)))).toMatchObject({ status: 400, code: 'INVALID_CODE' })
    expect(await prisma.user.findUnique({ where: { email: norm(e) } })).toBeNull()
  })

  it('the unknown email, a wrong code and an expired code are the same error', async () => {
    const e = mail('same')
    await svc.start(e, 'en', {}, T0)
    const good = lastCode(e)
    const wrong = await fail(svc.verify(e, wrongOf(good), APP, later(1000)))
    const unknown = await fail(svc.verify(mail('ghost'), '123456', APP, later(1000)))
    const expired = await fail(svc.verify(e, good, APP, later(CODE_TTL_MS + 1000)))
    expect(wrong).toEqual(unknown)
    expect(expired).toEqual(unknown)
  })

  it('a code works once only', async () => {
    const e = mail('once')
    await svc.start(e, 'en', {}, T0)
    const c = lastCode(e)
    await svc.verify(e, c, APP, later(1000))
    expect(await fail(svc.verify(e, c, APP, later(2000)))).toMatchObject({ status: 400, code: 'INVALID_CODE' })
  })

  it('two requests racing with the right code open one session only', async () => {
    const e = mail('race')
    await svc.start(e, 'en', {}, T0)
    const c = lastCode(e)
    const results = await Promise.all([fail(svc.verify(e, c, APP, later(1000))), fail(svc.verify(e, c, APP, later(1000)))])
    expect(results.filter((r) => r === null)).toHaveLength(1)
  })

  it('a new code invalidates the previous one for the same email', async () => {
    const e = mail('newer')
    await svc.start(e, 'en', {}, T0)
    const old = lastCode(e)
    await svc.start(e, 'en', {}, later(RESEND_AFTER_SEC * 1000 + 1000))
    const fresh = lastCode(e)
    if (old !== fresh) {
      expect(await fail(svc.verify(e, old, APP, later(70_000)))).toMatchObject({ status: 400 })
    }
    expect((await svc.verify(e, fresh, APP, later(71_000))).data.accessToken).toBeTruthy()
  })

  it('the 60 s resend cooldown sends nothing new and says how long to wait', async () => {
    const e = mail('cool')
    await svc.start(e, 'en', {}, T0)
    const sentBefore = sender.sent.length
    const again = await svc.start(e, 'en', {}, later(20_000))
    expect(again).toEqual({ resendAfterSec: 40 })
    expect(sender.sent.length).toBe(sentBefore)
    await svc.start(e, 'en', {}, later(61_000))
    expect(sender.sent.length).toBe(sentBefore + 1)
  })

  it('daily caps per email, per IP and per device answer 429', async () => {
    const e = mail('cap')
    for (let i = 0; i < DAILY_CAPS.email; i++) await svc.start(e, 'en', {}, later(i * 61_000))
    expect(await fail(svc.start(e, 'en', {}, later(DAILY_CAPS.email * 61_000)))).toMatchObject({ status: 429 })

    const ip = `ip-${run}-a`
    for (let i = 0; i < DAILY_CAPS.ip; i++) await svc.start(mail(`ipcap${i}`), 'en', { ip }, later(1000))
    expect(await fail(svc.start(mail('ipcap-x'), 'en', { ip }, later(2000)))).toMatchObject({ status: 429 })

    const deviceId = `device-${run}-1`
    for (let i = 0; i < DAILY_CAPS.device; i++) await svc.start(mail(`dev${i}`), 'en', { deviceId }, later(1000))
    expect(await fail(svc.start(mail('dev-x'), 'en', { deviceId }, later(2000)))).toMatchObject({ status: 429 })
    await prisma.loginCode.deleteMany({ where: { deviceId } })
  })

  it('a staff address gets the same answer but no email, and cannot sign in with a code', async () => {
    const e = mail('staff')
    await prisma.user.create({ data: { email: norm(e), password: await bcrypt.hash('x'.repeat(10), 4), role: UserRole.ADMIN } })
    const before = sender.sent.length
    expect(await svc.start(e, 'en', {}, T0)).toEqual({ resendAfterSec: RESEND_AFTER_SEC })
    expect(sender.sent.length).toBe(before)
    // Even with a code row in place (forged here), verify refuses staff.
    const code = '123456'
    await prisma.loginCode.updateMany({ where: { email: norm(e) }, data: { codeHash: svc.hashCode(norm(e), code) } })
    expect(await fail(svc.verify(e, code, APP, later(1000)))).toMatchObject({ status: 400, code: 'INVALID_CODE' })
  })

  it('a deleted account cannot sign in', async () => {
    const e = mail('deleted')
    const u = await prisma.user.create({ data: { email: norm(e), role: UserRole.USER, deletedAt: T0 } })
    await svc.start(e, 'en', {}, T0)
    expect(sender.sent.filter((m) => m.to === norm(e))).toHaveLength(0)
    await prisma.loginCode.updateMany({ where: { email: norm(e) }, data: { codeHash: svc.hashCode(norm(e), '654321') } })
    expect(await fail(svc.verify(e, '654321', APP, later(1000)))).toMatchObject({ status: 400, code: 'INVALID_CODE' })
    expect(await prisma.session.count({ where: { userId: u.id } })).toBe(0)
  })

  it('an existing owner with a password signs in by code and still signs in by password', async () => {
    const e = mail('owner')
    const phone = `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`
    const u = await prisma.user.create({
      data: { email: norm(e), phone, password: await bcrypt.hash('owner-pass-1', 4), role: UserRole.PLACE_OWNER },
    })
    await svc.start(e, 'en', {}, T0)
    const res = await svc.verify(e, lastCode(e), APP, later(1000))
    expect(res.data).toMatchObject({ isNew: false, user: { id: u.id, role: 'PLACE_OWNER' } })
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } })
    expect(row.emailVerifiedAt).toBeInstanceOf(Date)
    expect(row.password).toBeTruthy()
    // Phone + password is untouched.
    const login = await auth.ownerLogin({ phone, password: 'owner-pass-1' }, APP)
    expect(login.data.user.id).toBe(u.id)
  })

  it('a passwordless account can never pass a password check, not even with the dummy text', async () => {
    const e = mail('nopw')
    const phone = `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`
    await prisma.user.create({ data: { email: norm(e), phone, role: UserRole.USER } })
    for (const password of ['hawaleak-dummy-password', 'anything-at-all']) {
      expect(await fail(auth.ownerLogin({ phone, password }, APP))).toMatchObject({ status: 401 })
    }
    expect(await fail(auth.login({ email: norm(e), password: 'hawaleak-dummy-password' }, APP))).toMatchObject({ status: 401 })
  })

  it('the cleanup job removes codes expired more than 24 h ago and keeps recent ones', async () => {
    const e = mail('clean')
    const mk = (createdAt: Date) =>
      prisma.loginCode.create({
        data: { email: norm(e), codeHash: 'a'.repeat(64), createdAt, expiresAt: new Date(createdAt.getTime() + CODE_TTL_MS), consumedAt: createdAt },
      })
    await mk(new Date(T0.getTime() - 3 * 86_400_000))
    const keep = await mk(new Date(T0.getTime() - 3_600_000))
    const job = new LoginCodeCleanupJob({} as never, prisma as unknown as PrismaService)
    expect(await job.work(T0)).toBeGreaterThanOrEqual(1)
    const left = await prisma.loginCode.findMany({ where: { email: norm(e) } })
    expect(left.map((r) => r.id)).toEqual([keep.id])
    expect(await job.work(T0)).toBe(0)
  })
})
