import { randomUUID } from 'node:crypto'
import { JwtService } from '@nestjs/jwt'
import { PrismaPg } from '@prisma/adapter-pg'
import {
  AreaStatus,
  BusinessRole,
  BusinessStatus,
  ChangeSource,
  ClaimChannel,
  ClaimStatus,
  MembershipStatus,
  PrismaClient,
  UserRole,
} from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { Pool } from 'pg'
import type { PrismaService } from '../../prisma.service'
import { AccountService } from './account.service'
import { AuthService } from './auth.service'
import type { ClientContext } from './client-context'
import { JwtStrategy } from './jwt.strategy'
import type { MfaService } from './mfa/mfa.service'
import { SessionsService } from './sessions.service'

/**
 * Account deletion and password change (ADR-062) against a REAL Postgres:
 * foreign keys left intact, the sole-owner block, membership cleanup, sessions
 * revoked, the deleted account refused at sign-in and by its old token, and
 * the phone registering again.
 *
 * Runs only when `TEST_DATABASE_URL` is set (CI sets it); a local throwaway
 * database only; never reads `.env`. Creates and deletes only its own rows.
 */

const TEST_URL = process.env.TEST_DATABASE_URL
const REQUIRED = process.env.REQUIRE_INTEGRATION_DB === '1'

function assertSafeTestDatabaseUrl(raw: string | undefined, shared: string | undefined = process.env.DATABASE_URL): string {
  if (!raw) throw new Error('TEST_DATABASE_URL is not set')
  const url = new URL(raw)
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') throw new Error('TEST_DATABASE_URL must be a postgres URL')
  if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    throw new Error('refusing to run: TEST_DATABASE_URL must point at localhost or 127.0.0.1')
  }
  for (const key of ['host', 'hostaddr', 'service']) {
    if (url.searchParams.has(key)) throw new Error(`refusing to run: TEST_DATABASE_URL has a "${key}" parameter`)
  }
  if (!/test/i.test(decodeURIComponent(url.pathname.slice(1)))) {
    throw new Error('refusing to run: the test database name must contain "test"')
  }
  if (shared && shared.trim() === raw.trim()) throw new Error('refusing to run: TEST_DATABASE_URL equals DATABASE_URL')
  return raw
}

describe('account integration database guard (no database needed)', () => {
  it('refuses a remote host and a name without "test"', () => {
    expect(() => assertSafeTestDatabaseUrl('postgresql://u:p@db.example.com/hawaleak_test', undefined)).toThrow()
    expect(() => assertSafeTestDatabaseUrl('postgresql://u:p@localhost/hawaleak', undefined)).toThrow()
  })
  it('CI cannot silently skip the database suite', () => {
    if (REQUIRED) expect(TEST_URL).toBeTruthy()
  })
})

const suite = TEST_URL || REQUIRED ? describe : describe.skip

const APP: ClientContext = { refresh: true, audience: 'business' }
const PASSWORD = 'correct-password'

suite('account deletion and password change on a real Postgres', () => {
  jest.setTimeout(60_000)

  let prisma: PrismaClient
  let account: AccountService
  let auth: AuthService
  let sessions: SessionsService
  let strategy: JwtStrategy
  let AREA: string
  let CATEGORY: string
  const userIds: string[] = []
  const businessIds: string[] = []
  const placeIds: string[] = []

  // Unique valid Egyptian numbers per run: +20 10 then 8 digits.
  const newPhone = () => `+2010${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`
  const makeUser = async (role: UserRole = UserRole.PLACE_OWNER, extra: { email?: string } = {}) => {
    const phone = extra.email ? null : newPhone()
    const u = await prisma.user.create({
      data: { phone, email: extra.email ?? null, password: await bcrypt.hash(PASSWORD, 4), role },
      select: { id: true, phone: true },
    })
    userIds.push(u.id)
    return u as { id: string; phone: string | null }
  }
  const makeBusiness = async (status: BusinessStatus = BusinessStatus.ACTIVE) => {
    const b = await prisma.business.create({
      data: { name: `Account IT ${randomUUID().slice(0, 6)}`, primaryCategoryId: CATEGORY, status },
      select: { id: true },
    })
    businessIds.push(b.id)
    return b.id
  }
  const member = (businessId: string, userId: string, role: BusinessRole, status: MembershipStatus = MembershipStatus.ACTIVE) =>
    prisma.businessMembership.create({ data: { businessId, userId, role, status, source: 'CARD' }, select: { id: true } })
  const signIn = async (u: { id: string; phone: string | null }) => {
    const tokens = await sessions.start({ id: u.id, role: UserRole.PLACE_OWNER, email: null, phone: u.phone }, 'owner', APP)
    const decoded = new JwtService({}).decode(tokens.accessToken) as { sid: string }
    return { ...tokens, sid: decoded.sid }
  }
  const asAuth = (u: { id: string }, sid?: string) => ({ sub: u.id, role: UserRole.PLACE_OWNER, sid })
  const code = (p: Promise<unknown>) =>
    p.then(
      () => null,
      (e) => ({ status: e.status as number, code: e.response?.code as string | undefined, response: e.response }),
    )

  beforeAll(async () => {
    const url = assertSafeTestDatabaseUrl(TEST_URL)
    prisma = new PrismaClient({ adapter: new PrismaPg(new Pool({ connectionString: url, max: 4 })) })
    const db = prisma as unknown as PrismaService
    const config = { get: (_k: string, d: unknown) => d, getOrThrow: () => 'test-secret' }
    sessions = new SessionsService(db, new JwtService({ secret: 'test-secret' }), config as never)
    account = new AccountService(db, sessions, { deleteUserData: async () => true } as never)
    auth = new AuthService(db, sessions, {} as MfaService)
    strategy = new JwtStrategy(config as never, sessions)
    const suffix = randomUUID().slice(0, 8)
    AREA = (
      await prisma.area.create({
        data: { slug: `it-acc-${suffix}`, slugAr: `it-acc-ar-${suffix}`, nameAr: 'منطقة', nameEn: 'Area', lat: 30, lng: 31, radiusKm: 5, status: AreaStatus.LIVE },
        select: { id: true },
      })
    ).id
    CATEGORY = (
      await prisma.category.create({
        data: { slug: `it-accc-${suffix}`, nameAr: 'ت', nameEn: 'T', pluralAr: 'ت', pluralEn: 'Ts', icon: 'help', colorKey: 'teal' },
        select: { id: true },
      })
    ).id
  })

  afterAll(async () => {
    if (!prisma) return
    try {
      await prisma.placeChange.deleteMany({ where: { placeId: { in: placeIds } } })
      await prisma.claimRequest.deleteMany({ where: { businessId: { in: businessIds } } })
      await prisma.riderProfile.deleteMany({ where: { userId: { in: userIds } } })
      await prisma.place.deleteMany({ where: { id: { in: placeIds } } })
      await prisma.business.deleteMany({ where: { id: { in: businessIds } } })
      await prisma.auditEvent.deleteMany({ where: { actorId: { in: userIds } } })
      await prisma.user.deleteMany({ where: { id: { in: userIds } } })
      if (CATEGORY) await prisma.category.deleteMany({ where: { id: CATEGORY } })
      if (AREA) await prisma.area.deleteMany({ where: { id: AREA } })
    } finally {
      await prisma.$disconnect()
    }
  })

  describe('change password', () => {
    it('keeps the current session and its refresh token, revokes the others, and the new password signs in', async () => {
      const u = await makeUser()
      const here = await signIn(u)
      const other = await signIn(u)
      const res = await account.changePassword(asAuth(u, here.sid), { currentPassword: PASSWORD, newPassword: 'another-password' })
      expect(res.data.sessionsRevoked).toBe(1)

      expect(await sessions.check(here.sid)).not.toBeNull()
      expect(await sessions.check(other.sid)).toBeNull()
      // The current device keeps refreshing; the other device's refresh token is dead.
      await expect(sessions.refresh(here.refreshToken!)).resolves.toBeDefined()
      await expect(sessions.refresh(other.refreshToken!)).rejects.toMatchObject({ status: 401 })

      await expect(auth.ownerLogin({ phone: u.phone!, password: PASSWORD }, APP)).rejects.toMatchObject({ status: 401 })
      await expect(auth.ownerLogin({ phone: u.phone!, password: 'another-password' }, APP)).resolves.toBeDefined()
      expect(await prisma.auditEvent.count({ where: { actorId: u.id, action: 'user.password_changed' } })).toBe(1)
    })

    it('a wrong current password changes nothing and revokes nothing', async () => {
      const u = await makeUser()
      const here = await signIn(u)
      const other = await signIn(u)
      expect(await code(account.changePassword(asAuth(u, here.sid), { currentPassword: 'wrong-wrong', newPassword: 'another-password' }))).toMatchObject({
        status: 400,
        code: 'INVALID_PASSWORD',
      })
      expect(await sessions.check(other.sid)).not.toBeNull()
      await expect(auth.ownerLogin({ phone: u.phone!, password: PASSWORD }, APP)).resolves.toBeDefined()
    })
  })

  describe('delete account', () => {
    it('blocks the Owner of a business that is not archived, and nothing changes', async () => {
      const u = await makeUser()
      const biz = await makeBusiness(BusinessStatus.ACTIVE)
      await member(biz, u.id, BusinessRole.OWNER)
      const s = await signIn(u)
      const err = await code(account.deleteAccount(asAuth(u, s.sid), { password: PASSWORD, confirm: true }))
      expect(err).toMatchObject({ status: 409, code: 'SOLE_OWNER' })
      expect(err!.response.businesses).toEqual([{ id: biz, name: expect.any(String), status: 'ACTIVE' }])
      const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } })
      expect(row.phone).toBe(u.phone)
      expect(row.deletedAt).toBeNull()
      expect(await sessions.check(s.sid)).not.toBeNull()
      expect((await prisma.businessMembership.findFirstOrThrow({ where: { businessId: biz, userId: u.id } })).status).toBe('ACTIVE')
    })

    it('blocks a Owner of a draft business too, and allows it once archived', async () => {
      const u = await makeUser()
      const draft = await makeBusiness(BusinessStatus.DRAFT)
      await member(draft, u.id, BusinessRole.OWNER)
      expect(await code(account.deleteAccount(asAuth(u), { password: PASSWORD, confirm: true }))).toMatchObject({ status: 409, code: 'SOLE_OWNER' })
      await prisma.business.update({ where: { id: draft }, data: { status: BusinessStatus.ARCHIVED, archivedAt: new Date() } })
      await expect(account.deleteAccount(asAuth(u), { password: PASSWORD, confirm: true })).resolves.toMatchObject({ data: { deleted: true } })
    })

    it('anonymises the row, removes every membership and revokes every session', async () => {
      const u = await makeUser()
      const owner = await makeUser()
      const bizA = await makeBusiness()
      const bizB = await makeBusiness()
      const archived = await makeBusiness(BusinessStatus.ARCHIVED)
      await member(bizA, owner.id, BusinessRole.OWNER)
      await member(bizA, u.id, BusinessRole.ADMIN)
      await member(bizB, owner.id, BusinessRole.OWNER)
      await member(bizB, u.id, BusinessRole.STAFF, MembershipStatus.SUSPENDED)
      await member(archived, u.id, BusinessRole.OWNER)
      const s1 = await signIn(u)
      const s2 = await signIn(u)

      const res = await account.deleteAccount(asAuth(u, s1.sid), { password: PASSWORD, confirm: true })
      expect(res.data).toMatchObject({ deleted: true, membershipsRemoved: 3, sessionsRevoked: 2 })

      const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } })
      expect(row).toMatchObject({ phone: null, email: null, role: UserRole.USER })
      expect(row.deletedAt).toBeInstanceOf(Date)
      expect(await bcrypt.compare(PASSWORD, row.password!)).toBe(false)

      const mine = await prisma.businessMembership.findMany({ where: { userId: u.id } })
      expect(mine).toHaveLength(3)
      expect(mine.every((m) => m.status === MembershipStatus.REMOVED && m.removedAt)).toBe(true)
      // The other members are untouched.
      expect(await prisma.businessMembership.count({ where: { userId: owner.id, status: MembershipStatus.ACTIVE } })).toBe(2)

      for (const s of [s1, s2]) {
        expect(await sessions.check(s.sid)).toBeNull()
        await expect(sessions.refresh(s.refreshToken!)).rejects.toMatchObject({ status: 401 })
      }
      expect(await prisma.refreshToken.count({ where: { session: { userId: u.id } } })).toBe(0)
      const actions = (await prisma.auditEvent.findMany({ where: { actorId: u.id } })).map((a) => a.action)
      expect(actions).toEqual(expect.arrayContaining(['user.deleted', 'membership.removed']))
      expect(JSON.stringify(await prisma.auditEvent.findMany({ where: { actorId: u.id } }))).not.toContain(u.phone!)
    })

    it('the deleted account cannot sign in, and an old token without a session id stops too', async () => {
      const u = await makeUser()
      const phone = u.phone!
      await account.deleteAccount(asAuth(u), { password: PASSWORD, confirm: true })
      await expect(auth.ownerLogin({ phone, password: PASSWORD }, APP)).rejects.toMatchObject({ status: 401 })
      await expect(strategy.validate({ sub: u.id, role: UserRole.PLACE_OWNER })).rejects.toMatchObject({ status: 401 })
      // A second delete with the old token is refused too.
      expect(await code(account.deleteAccount(asAuth(u), { password: PASSWORD, confirm: true }))).toMatchObject({ status: 401 })
    })

    it('the phone registers again as a brand-new account', async () => {
      const u = await makeUser()
      const phone = u.phone!
      await account.deleteAccount(asAuth(u), { password: PASSWORD, confirm: true })
      const res = await auth.ownerSignup({ phone, password: 'a-fresh-password' }, APP)
      expect(res.data.user.phone).toBe(phone)
      expect(res.data.user.id).not.toBe(u.id)
      userIds.push(res.data.user.id)
      // The new account has none of the old one's links.
      expect(await prisma.businessMembership.count({ where: { userId: res.data.user.id } })).toBe(0)
    })

    it('keeps what other records need: a change history row survives, pointing at the tombstone', async () => {
      const u = await makeUser()
      const biz = await makeBusiness(BusinessStatus.ARCHIVED)
      const place = await prisma.place.create({
        data: { name: 'Account IT place', categoryId: CATEGORY, areaId: AREA, lat: 30, lng: 31, businessId: biz },
        select: { id: true },
      })
      placeIds.push(place.id)
      await member(biz, u.id, BusinessRole.OWNER)
      const change = await prisma.placeChange.create({
        data: { placeId: place.id, actorId: u.id, actorRole: UserRole.PLACE_OWNER, source: ChangeSource.OWNER, field: 'name' },
        select: { id: true },
      })
      await account.deleteAccount(asAuth(u), { password: PASSWORD, confirm: true })
      const kept = await prisma.placeChange.findUniqueOrThrow({ where: { id: change.id } })
      expect(kept.actorId).toBe(u.id)
      expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).phone).toBeNull()
    })

    it('withdraws open claims and clears their notes; cancels open transfers to the user', async () => {
      const u = await makeUser()
      const biz = await makeBusiness()
      const place = await prisma.place.create({
        data: { name: 'Account IT claim place', categoryId: CATEGORY, areaId: AREA, lat: 30, lng: 31, businessId: biz },
        select: { id: true },
      })
      placeIds.push(place.id)
      const other = await makeUser()
      await member(biz, other.id, BusinessRole.OWNER)
      const claim = await prisma.claimRequest.create({
        data: { businessId: biz, placeId: place.id, claimantId: u.id, channel: ClaimChannel.ONLINE, status: ClaimStatus.PENDING, note: 'call me on 0100' },
        select: { id: true },
      })
      const transfer = await prisma.ownershipTransfer.create({
        data: { businessId: biz, fromUserId: other.id, toUserId: u.id, status: 'REQUESTED' },
        select: { id: true },
      })
      const res = await account.deleteAccount(asAuth(u), { password: PASSWORD, confirm: true })
      expect(res.data).toMatchObject({ claimsWithdrawn: 1, transfersCancelled: 1 })
      expect(await prisma.claimRequest.findUniqueOrThrow({ where: { id: claim.id } })).toMatchObject({ status: 'WITHDRAWN', note: null })
      expect((await prisma.ownershipTransfer.findUniqueOrThrow({ where: { id: transfer.id } })).status).toBe('CANCELLED')
      await prisma.ownershipTransfer.delete({ where: { id: transfer.id } })
    })

    it('refuses a staff account', async () => {
      const staff = await makeUser(UserRole.ADMIN, { email: `it-acc-${randomUUID().slice(0, 8)}@example.test` })
      expect(await code(account.deleteAccount({ sub: staff.id, role: UserRole.ADMIN }, { password: PASSWORD, confirm: true }))).toMatchObject({
        status: 403,
        code: 'INTERNAL_ACCOUNT',
      })
      expect((await prisma.user.findUniqueOrThrow({ where: { id: staff.id } })).deletedAt).toBeNull()
    })

    it('two deletions racing on the same account leave one clean tombstone', async () => {
      const u = await makeUser()
      const biz = await makeBusiness()
      const owner = await makeUser()
      await member(biz, owner.id, BusinessRole.OWNER)
      await member(biz, u.id, BusinessRole.EDITOR)
      const results = await Promise.all([
        code(account.deleteAccount(asAuth(u), { password: PASSWORD, confirm: true })),
        code(account.deleteAccount(asAuth(u), { password: PASSWORD, confirm: true })),
      ])
      // Exactly one wins; the other is refused (401, or 400 if it read the new password hash).
      expect(results.filter((r) => r === null)).toHaveLength(1)
      for (const r of results) if (r) expect([400, 401]).toContain(r.status)
      const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } })
      expect(row.deletedAt).not.toBeNull()
      expect(row.phone).toBeNull()
    })

    it('tombstones a rider account (ADR-063) and blocks deletion when holding an active task', async () => {
      const admin = await makeUser(UserRole.ADMIN, { email: `it-rider-adm-${randomUUID().slice(0, 8)}@example.test` })
      const riderUser = await makeUser(UserRole.USER)
      const biz = await makeBusiness()
      const place = await prisma.place.create({
        data: { name: 'Rider IT place', categoryId: CATEGORY, areaId: AREA, lat: 30, lng: 31, businessId: biz },
        select: { id: true },
      })
      placeIds.push(place.id)
      const profile = await prisma.riderProfile.create({
        data: { userId: riderUser.id, displayName: 'Rider IT', status: 'ACTIVE', available: true, createdById: admin.id },
        select: { id: true },
      })
      const task = await prisma.deliveryTask.create({
        data: { pickupPlaceId: place.id, dropoffLabel: 'Drop', dropoffLat: 30, dropoffLng: 31, status: 'ASSIGNED', riderId: profile.id, createdById: admin.id },
        select: { id: true },
      })
      expect(await code(account.deleteAccount({ sub: riderUser.id, role: UserRole.USER }, { password: PASSWORD, confirm: true }))).toMatchObject({
        status: 409,
        code: 'ACTIVE_DELIVERY',
      })
      await prisma.deliveryTask.update({ where: { id: task.id }, data: { status: 'DELIVERED' } })
      const res = await account.deleteAccount({ sub: riderUser.id, role: UserRole.USER }, { password: PASSWORD, confirm: true })
      expect(res.data).toMatchObject({ deleted: true, offersDeclined: 0 })
      const freshProfile = await prisma.riderProfile.findUniqueOrThrow({ where: { id: profile.id } })
      expect(freshProfile).toMatchObject({ status: 'DELETED', available: false, displayName: 'Deleted rider' })
      expect(freshProfile.deletedAt).toBeInstanceOf(Date)
      await prisma.deliveryTask.delete({ where: { id: task.id } })
    })
  })
})
