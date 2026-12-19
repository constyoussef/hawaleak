import { randomUUID } from 'node:crypto'
import { JwtService } from '@nestjs/jwt'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient, UserRole } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { Pool } from 'pg'
import type { PrismaService } from '../../prisma.service'
import { AccountService } from '../auth/account.service'
import type { ClientContext } from '../auth/client-context'
import { SessionsService } from '../auth/sessions.service'
import { PushService } from './push.service'
import { FakeExpo } from './testing/fake-push'

/**
 * Push tokens on a REAL Postgres: upsert and reassign, removal on sign-out,
 * sign-out everywhere and account deletion, cascade on the user, and the
 * receipts cleanup. Runs only with `TEST_DATABASE_URL` (a local `*test*`
 * database); creates and deletes only its own rows.
 */
const TEST_URL = process.env.TEST_DATABASE_URL
const suite = TEST_URL || process.env.REQUIRE_INTEGRATION_DB === '1' ? describe : describe.skip

suite('push tokens on a real Postgres', () => {
  jest.setTimeout(60_000)
  let prisma: PrismaClient
  let sessions: SessionsService
  let push: PushService
  let expo: FakeExpo
  let account: AccountService
  const userIds: string[] = []
  const tok = () => `ExponentPushToken[${randomUUID().replace(/-/g, '').slice(0, 22)}]`

  const makeUser = async () => {
    const u = await prisma.user.create({
      data: { phone: `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`, password: await bcrypt.hash('pw-123456', 4), role: UserRole.USER },
      select: { id: true, phone: true },
    })
    userIds.push(u.id)
    return u
  }
  const signIn = async (u: { id: string; phone: string | null }, audience: ClientContext['audience'] = 'delivery') => {
    const t = await sessions.start({ id: u.id, role: UserRole.USER, email: null, phone: u.phone }, 'owner', { refresh: false, audience })
    const sid = (new JwtService({}).decode(t.accessToken) as { sid: string }).sid
    return { sub: u.id, role: UserRole.USER, aud: audience, sid }
  }
  const count = (where: object) => prisma.pushToken.count({ where })

  beforeAll(async () => {
    if (!TEST_URL) throw new Error('TEST_DATABASE_URL is not set')
    const url = new URL(TEST_URL)
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !/test/i.test(url.pathname)) throw new Error('refusing to run: not a local test database')
    prisma = new PrismaClient({ adapter: new PrismaPg(new Pool({ connectionString: TEST_URL, max: 4 })) })
    const db = prisma as unknown as PrismaService
    const config = { get: (_k: string, d: unknown) => d, getOrThrow: () => 'test-secret' }
    sessions = new SessionsService(db, new JwtService({ secret: 'test-secret' }), config as never)
    expo = new FakeExpo()
    push = new PushService(db, expo)
    account = new AccountService(db, sessions, { deleteUserData: async () => true } as never)
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: userIds } } })
    await prisma.$disconnect()
  })

  it('register is an upsert; the same token under another account moves to it', async () => {
    const a = await makeUser()
    const b = await makeUser()
    const authA = await signIn(a)
    const authB = await signIn(b, 'app')
    const token = tok()
    await push.register(authA as never, { token, platform: 'ios', locale: 'en-GB' })
    await push.register(authA as never, { token, platform: 'ios', locale: 'ar' })
    expect(await count({ token })).toBe(1)
    await push.register(authB as never, { token, platform: 'android', locale: 'ar' })
    expect(await prisma.pushToken.findUnique({ where: { token } })).toMatchObject({ userId: b.id, app: 'consumer', platform: 'android', sessionId: authB.sid })
  })

  it('sign-out removes only that session\'s tokens; sign out everywhere removes the rest', async () => {
    const u = await makeUser()
    const s1 = await signIn(u)
    const s2 = await signIn(u)
    const [t1, t2] = [tok(), tok()]
    await push.register(s1 as never, { token: t1, platform: 'ios', locale: 'ar' })
    await push.register(s2 as never, { token: t2, platform: 'ios', locale: 'ar' })
    await sessions.revoke(s1.sid, 'logout')
    expect(await count({ token: t1 })).toBe(0)
    expect(await count({ token: t2 })).toBe(1)
    await sessions.revokeAll(u.id, 'logout_all')
    expect(await count({ userId: u.id })).toBe(0)
  })

  it('a password change keeps the current device and drops the others', async () => {
    const u = await makeUser()
    const s1 = await signIn(u)
    const s2 = await signIn(u)
    await push.register(s1 as never, { token: tok(), platform: 'ios', locale: 'ar' })
    await push.register(s2 as never, { token: tok(), platform: 'ios', locale: 'ar' })
    await sessions.revokeOthers(u.id, s1.sid, 'password_changed')
    expect(await count({ userId: u.id, sessionId: s1.sid })).toBe(1)
    expect(await count({ userId: u.id, sessionId: s2.sid })).toBe(0)
  })

  it('account deletion removes every token of the user', async () => {
    const u = await makeUser()
    const s = await signIn(u, 'app')
    await push.register(s as never, { token: tok(), platform: 'ios', locale: 'ar' })
    await account.deleteAccount({ sub: u.id, role: UserRole.USER, sid: s.sid } as never, { password: 'pw-123456', confirm: true })
    expect(await count({ userId: u.id })).toBe(0)
  })

  it('sends, stores tickets, and the receipts job disables a dead device and clears tickets', async () => {
    process.env.PUSH = 'on'
    try {
      const u = await makeUser()
      const s = await signIn(u)
      const token = tok()
      await push.register(s as never, { token, platform: 'ios', locale: 'en' })
      await push.sendToUser(u.id, 'delivery', { id: 'delivery.offer.new' })
      expect(expo.all.filter((m) => m.to === token)).toHaveLength(1)
      const ticket = await prisma.pushTicket.findFirstOrThrow({ where: { pushToken: { token } } })
      expo.receipts[ticket.ticketId] = { status: 'error', details: { error: 'DeviceNotRegistered' } }
      await push.processReceipts()
      expect((await prisma.pushToken.findUniqueOrThrow({ where: { token } })).disabledAt).toBeInstanceOf(Date)
      expect(await prisma.pushTicket.count({ where: { ticketId: ticket.ticketId } })).toBe(0)
    } finally {
      delete process.env.PUSH
    }
  })
})
