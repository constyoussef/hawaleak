import { randomUUID } from 'node:crypto'
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { PrismaPg } from '@prisma/adapter-pg'
import {
  AreaStatus,
  BusinessRole,
  BusinessStatus,
  ClaimChannel,
  ClaimStatus,
  PrismaClient,
  UsageKind,
  UserRole,
  VerificationStatus,
} from '@prisma/client'
import { Pool } from 'pg'
import type { PrismaService } from '../../prisma.service'
import { CardClaimService } from '../claims/card-claim.service'
import { generateClaimCode, hashClaimCode } from '../claims/claim-code'
import { ClaimantClaimsService } from '../claims/claimant-claims.service'
import type { EvidenceService } from '../claims/evidence.service'
import { addDays, dateToDay, dayToDate } from '../usage/cairo-day'
import { lockUsageTables } from '../usage/usage-db-lock'
import { rollUpDay } from '../usage/usage-rollup'
import { BusinessAccess } from './business-access.service'
import { BusinessesService } from './businesses.service'
import { InsightsService } from './insights.service'

/**
 * Business milestones 1 and 2 against a REAL Postgres: the insights read
 * (rollups for finished days, raw events for today, by hour, unique
 * phones), tenant isolation and branch limits, the registration state in
 * `GET /me/businesses`, a signed-in USER redeeming a claim card, and a
 * withdrawn draft claim reopening the draft.
 *
 * Runs only when `TEST_DATABASE_URL` is set (CI sets it). A local throwaway
 * database only (host `localhost` or `127.0.0.1`, name containing `test`,
 * never `DATABASE_URL`); never reads `.env`. It creates and deletes only its
 * own rows. It shares the usage tables with usage.integration.spec.ts, which
 * needs them otherwise empty, so both hold `lockUsageTables` while they run.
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

describe('business M1/M2 integration database guard (no database needed)', () => {
  it('refuses a remote host and a name without "test"', () => {
    expect(() => assertSafeTestDatabaseUrl('postgresql://u:p@db.example.com/hawaleak_test', undefined)).toThrow()
    expect(() => assertSafeTestDatabaseUrl('postgresql://u:p@localhost/hawaleak', undefined)).toThrow()
  })
  it('CI cannot silently skip the database suite', () => {
    if (REQUIRED) expect(TEST_URL).toBeTruthy()
  })
})

const suite = TEST_URL || REQUIRED ? describe : describe.skip

// "Now": noon in Cairo on 2027-03-10 (UTC+2 in March). Days before it are rolled up, today is not.
const NOW = new Date('2027-03-10T10:00:00Z')
const TODAY = '2027-03-10'
const I = (n: number) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`

suite('business insights and registration on a real Postgres', () => {
  jest.setTimeout(60_000)

  const suffix = randomUUID().slice(0, 8)
  let prisma: PrismaClient
  let unlockUsage: (() => Promise<void>) | undefined
  let insights: InsightsService
  let businesses: BusinessesService
  let cards: CardClaimService
  let claimants: ClaimantClaimsService
  let AREA: string
  let CATEGORY: string
  let BIZ_A: string
  let BIZ_B: string
  let PA1: string
  let PA2: string
  let PB1: string
  const users: Record<'owner' | 'staff' | 'viewer' | 'other' | 'newcomer', string> = {} as never
  const businessIds: string[] = []
  const placeIds: string[] = []
  const userIds: string[] = []

  const makeUser = async (name: string, role: UserRole) => {
    const u = await prisma.user.create({
      data: { phone: `it-${suffix}-${name}`, password: 'x', role },
      select: { id: true },
    })
    userIds.push(u.id)
    return u.id
  }
  const makeBusiness = async (name: string, status: BusinessStatus = BusinessStatus.ACTIVE, verification: VerificationStatus = VerificationStatus.VERIFIED) => {
    const b = await prisma.business.create({
      data: { name: `${name} ${suffix}`, primaryCategoryId: CATEGORY, status, verification },
      select: { id: true },
    })
    businessIds.push(b.id)
    return b.id
  }
  const makePlace = async (businessId: string, name: string) => {
    const p = await prisma.place.create({
      data: { name: `${name} ${suffix}`, categoryId: CATEGORY, areaId: AREA, lat: 30, lng: 31, businessId },
      select: { id: true },
    })
    placeIds.push(p.id)
    return p.id
  }
  const member = (businessId: string, userId: string, role: BusinessRole, branches: string[] = []) =>
    prisma.businessMembership.create({
      data: { businessId, userId, role, source: 'CARD', branches: { create: branches.map((placeId) => ({ placeId })) } },
    })
  const event = (at: string, kind: UsageKind, install: string, placeId: string) =>
    prisma.usageEvent.create({ data: { kind, installId: install, placeId, areaId: AREA, createdAt: new Date(at) } })
  // Only this spec's own rows: its places, its installs, its days. The usage
  // integration spec reads whole-table totals, so the two never run at once
  // (lockUsageTables), and neither deletes the other's rows.
  const FIXTURE_DAYS = Array.from({ length: 8 }, (_, i) => addDays('2027-03-03', i)).map(dayToDate)
  const wipeUsage = async () => {
    const mine = { OR: [{ placeId: { in: placeIds } }, { installId: { in: [I(6)] } }] }
    await prisma.usageEvent.deleteMany({ where: mine })
    await prisma.usageDaily.deleteMany({ where: { placeId: { in: placeIds } } })
    await prisma.usageRollup.deleteMany({ where: { day: { in: FIXTURE_DAYS } } })
  }

  beforeAll(async () => {
    const url = assertSafeTestDatabaseUrl(TEST_URL)
    unlockUsage = await lockUsageTables(url)
    prisma = new PrismaClient({ adapter: new PrismaPg(new Pool({ connectionString: url, max: 4 })) })
    const db = prisma as unknown as PrismaService
    const access = new BusinessAccess(db)
    insights = new InsightsService(db, access)
    businesses = new BusinessesService(db, access)
    cards = new CardClaimService(db)
    claimants = new ClaimantClaimsService(db, {} as EvidenceService)

    AREA = (
      await prisma.area.create({
        data: { slug: `it-bm-${suffix}`, slugAr: `it-bm-ar-${suffix}`, nameAr: 'منطقة', nameEn: 'Area', lat: 30, lng: 31, radiusKm: 5, status: AreaStatus.LIVE },
        select: { id: true },
      })
    ).id
    CATEGORY = (
      await prisma.category.create({
        data: { slug: `it-bmc-${suffix}`, nameAr: 'ت', nameEn: 'T', pluralAr: 'ت', pluralEn: 'Ts', icon: 'help', colorKey: 'teal' },
        select: { id: true },
      })
    ).id
    users.owner = await makeUser('owner', UserRole.PLACE_OWNER)
    users.staff = await makeUser('staff', UserRole.PLACE_OWNER)
    users.viewer = await makeUser('viewer', UserRole.PLACE_OWNER)
    users.other = await makeUser('other', UserRole.PLACE_OWNER)
    users.newcomer = await makeUser('newcomer', UserRole.USER)
    BIZ_A = await makeBusiness('A')
    BIZ_B = await makeBusiness('B')
    PA1 = await makePlace(BIZ_A, 'A1')
    PA2 = await makePlace(BIZ_A, 'A2')
    PB1 = await makePlace(BIZ_B, 'B1')
    await member(BIZ_A, users.owner, BusinessRole.OWNER)
    await member(BIZ_A, users.staff, BusinessRole.STAFF, [PA1])
    await member(BIZ_A, users.viewer, BusinessRole.VIEWER)
    await member(BIZ_B, users.other, BusinessRole.OWNER)
  })

  afterAll(async () => {
    if (!prisma) return // the guard refused: nothing was created
    try {
      await wipeUsage()
      const ids = (xs: (string | undefined)[]) => xs.filter((x): x is string => !!x)
      await prisma.place.deleteMany({ where: { id: { in: ids(placeIds) } } })
      await prisma.business.deleteMany({ where: { id: { in: ids(businessIds) } } })
      await prisma.user.deleteMany({ where: { id: { in: ids(userIds) } } })
      if (CATEGORY) await prisma.category.deleteMany({ where: { id: CATEGORY } })
      if (AREA) await prisma.area.deleteMany({ where: { id: AREA } })
    } finally {
      await prisma.$disconnect()
      await unlockUsage?.()
    }
  })

  describe('insights', () => {
    beforeEach(async () => {
      await wipeUsage()
      // 8 March (Cairo): 2 views from phone 1 and 1 from phone 2 on A1, a call on A2; 1 view on the other shop B1.
      await event('2027-03-08T09:00:00Z', UsageKind.PLACE_VIEW, I(1), PA1)
      await event('2027-03-08T09:05:00Z', UsageKind.PLACE_VIEW, I(1), PA1)
      await event('2027-03-08T10:00:00Z', UsageKind.PLACE_VIEW, I(2), PA1)
      await event('2027-03-08T11:00:00Z', UsageKind.CALL, I(2), PA2)
      await event('2027-03-08T11:00:00Z', UsageKind.PLACE_VIEW, I(3), PB1)
      // 9 March 22:30Z is 00:30 on 10 March in Cairo: it belongs to today, hour 0.
      await event('2027-03-09T22:30:00Z', UsageKind.WHATSAPP, I(4), PA1)
      // Today, still raw.
      await event('2027-03-10T08:00:00Z', UsageKind.DIRECTIONS, I(1), PA2)
      await event('2027-03-10T08:30:00Z', UsageKind.PLACE_VIEW, I(5), PA2)
      // APP_OPEN has no place and is not a shop number.
      await prisma.usageEvent.create({ data: { kind: UsageKind.APP_OPEN, installId: I(6), areaId: AREA, createdAt: new Date('2027-03-10T08:00:00Z') } })
      for (let d = '2027-03-04'; d <= '2027-03-09'; d = addDays(d, 1)) await prisma.$transaction((tx) => rollUpDay(tx, d))
    })

    it('equals the permanent totals for finished days, and the raw events for today', async () => {
      const { data } = await insights.insights(users.owner, BIZ_A, 7, NOW)
      expect(data).toMatchObject({ businessId: BIZ_A, days: 7, from: '2027-03-04', to: TODAY, floor: true })
      expect(data.daily.map((d) => d.day)).toEqual(['2027-03-04', '2027-03-05', '2027-03-06', '2027-03-07', '2027-03-08', '2027-03-09', TODAY])

      // Every finished day against the rollup rows of this business's branches.
      const rows = await prisma.usageDaily.findMany({ where: { placeId: { in: [PA1, PA2] } } })
      for (const d of data.daily.filter((x) => x.day < TODAY)) {
        const sum = (kind: UsageKind) => rows.filter((r) => dateToDay(r.day) === d.day && r.kind === kind).reduce((n, r) => n + r.count, 0)
        expect({ views: d.views, calls: d.calls, whatsapp: d.whatsapp, directions: d.directions }).toEqual({
          views: sum(UsageKind.PLACE_VIEW),
          calls: sum(UsageKind.CALL),
          whatsapp: sum(UsageKind.WHATSAPP),
          directions: sum(UsageKind.DIRECTIONS),
        })
      }
      const mar8 = data.daily.find((d) => d.day === '2027-03-08')!
      expect(mar8).toMatchObject({ views: 3, calls: 1, whatsapp: 0, directions: 0, uniquePhones: 2 })
      const today = data.daily.find((d) => d.day === TODAY)!
      expect(today).toMatchObject({ views: 1, calls: 0, whatsapp: 1, directions: 1, uniquePhones: 3 })
      expect(data.totals).toEqual({ views: 4, calls: 1, whatsapp: 1, directions: 1, uniquePhones: 4 })
      // Another shop's event never shows up.
      expect(data.daily.reduce((n, d) => n + d.views, 0)).toBe(4)
    })

    it('days=1 is today only, and days=30 pads empty days with zeros', async () => {
      const one = (await insights.insights(users.owner, BIZ_A, 1, NOW)).data
      expect(one.daily).toHaveLength(1)
      expect(one.totals).toEqual({ views: 1, calls: 0, whatsapp: 1, directions: 1, uniquePhones: 3 })
      const thirty = (await insights.insights(users.owner, BIZ_A, 30, NOW)).data
      expect(thirty.daily).toHaveLength(30)
      expect(thirty.daily[0]).toEqual({ day: '2027-02-09', views: 0, calls: 0, whatsapp: 0, directions: 0, uniquePhones: 0 })
      expect(thirty.totals.views).toBe(4)
    })

    it('splits by Cairo hour', async () => {
      const { byHour } = (await insights.insights(users.owner, BIZ_A, 7, NOW)).data
      expect(byHour).toHaveLength(24)
      const at = (h: number) => byHour[h]
      expect(at(0).whatsapp).toBe(1) // 22:30Z the day before is 00:30 in Cairo
      expect(at(11)).toMatchObject({ views: 2 }) // 09:00Z and 09:05Z on the 8th
      expect(at(12)).toMatchObject({ views: 1 }) // 10:00Z
      expect(at(13)).toMatchObject({ calls: 1 })
      expect(at(10)).toMatchObject({ directions: 1, views: 1 })
    })

    it('limits a branch-limited STAFF member to their branch; VIEWER reads everything', async () => {
      const staff = (await insights.insights(users.staff, BIZ_A, 7, NOW)).data
      expect(staff.placeIds).toEqual([PA1])
      expect(staff.totals).toEqual({ views: 3, calls: 0, whatsapp: 1, directions: 0, uniquePhones: 3 })
      const viewer = (await insights.insights(users.viewer, BIZ_A, 7, NOW)).data
      expect(viewer.placeIds.sort()).toEqual([PA1, PA2].sort())
      expect(viewer.totals.views).toBe(4)
    })

    it("404s for another business's owner and for a stranger, whichever way the id is asked", async () => {
      await expect(insights.insights(users.other, BIZ_A, 7, NOW)).rejects.toBeInstanceOf(NotFoundException)
      await expect(insights.insights(users.newcomer, BIZ_A, 7, NOW)).rejects.toBeInstanceOf(NotFoundException)
      await expect(insights.insights(users.owner, BIZ_B, 7, NOW)).rejects.toBeInstanceOf(NotFoundException)
      await expect(insights.insights(users.owner, 'no-such-business', 7, NOW)).rejects.toBeInstanceOf(NotFoundException)
    })

    it('gives zeros for a business with no branch the caller may see', async () => {
      const empty = await makeBusiness('Empty')
      await member(empty, users.owner, BusinessRole.OWNER)
      const { data } = await insights.insights(users.owner, empty, 7, NOW)
      expect(data.placeIds).toEqual([])
      expect(data.totals).toEqual({ views: 0, calls: 0, whatsapp: 0, directions: 0, uniquePhones: 0 })
      expect(data.floor).toBe(true)
    })
  })

  describe('registration', () => {
    it('lists a DRAFT business with its review state, and nothing for a live one', async () => {
      const user = await makeUser('reg1', UserRole.USER)
      const draft = await makeBusiness('Draft', BusinessStatus.DRAFT, VerificationStatus.UNVERIFIED)
      const place = await makePlace(draft, 'D1')
      await member(draft, user, BusinessRole.OWNER)
      const state = async () => (await businesses.mine(user)).items.find((i) => i.business.id === draft)!.business.registration

      expect(await state()).toEqual({ state: 'DRAFT', claimId: null, infoRequest: null, reason: null })

      const claim = await prisma.claimRequest.create({
        data: { businessId: draft, placeId: place, claimantId: user, channel: ClaimChannel.ONLINE, status: ClaimStatus.PENDING },
      })
      await prisma.business.update({ where: { id: draft }, data: { verification: VerificationStatus.PENDING } })
      expect(await state()).toMatchObject({ state: 'UNDER_REVIEW', claimId: claim.id })

      await prisma.claimRequest.update({ where: { id: claim.id }, data: { status: ClaimStatus.MORE_INFO_REQUIRED, infoRequest: 'Send the shop sign' } })
      expect(await state()).toMatchObject({ state: 'MORE_INFO_REQUIRED', infoRequest: 'Send the shop sign' })

      await prisma.claimRequest.update({ where: { id: claim.id }, data: { status: ClaimStatus.REJECTED, reason: 'Photo not at the shop' } })
      await prisma.business.update({ where: { id: draft }, data: { verification: VerificationStatus.REJECTED } })
      expect(await state()).toMatchObject({ state: 'REJECTED', reason: 'Photo not at the shop' })

      // A live business has no registration state.
      await member(BIZ_A, user, BusinessRole.VIEWER)
      const live = (await businesses.mine(user)).items.find((i) => i.business.id === BIZ_A)!
      expect(live.business.registration).toBeNull()
    })

    it('a withdrawn claim puts the draft back to UNVERIFIED so it can be sent again', async () => {
      const user = await makeUser('reg2', UserRole.USER)
      const draft = await makeBusiness('Draft2', BusinessStatus.DRAFT, VerificationStatus.PENDING)
      const place = await makePlace(draft, 'D2')
      await member(draft, user, BusinessRole.OWNER)
      const claim = await prisma.claimRequest.create({
        data: { businessId: draft, placeId: place, claimantId: user, channel: ClaimChannel.ONLINE, status: ClaimStatus.PENDING },
      })
      await claimants.withdraw(user, claim.id, NOW)
      expect((await prisma.business.findUniqueOrThrow({ where: { id: draft } })).verification).toBe(VerificationStatus.UNVERIFIED)
      expect((await businesses.mine(user)).items[0].business.registration?.state).toBe('DRAFT')
    })
  })

  describe('claim card by a signed-in account', () => {
    const issue = async (placeId: string) => {
      const code = generateClaimCode()
      await prisma.claimCode.create({ data: { codeHash: hashClaimCode(code), placeId, expiresAt: new Date(NOW.getTime() + 86_400_000) } })
      return code
    }

    it('makes a plain USER the Owner and a PLACE_OWNER, records an approved card claim, and burns the code', async () => {
      const biz = await makeBusiness('Carded', BusinessStatus.ACTIVE, VerificationStatus.UNVERIFIED)
      const place = await makePlace(biz, 'C1')
      const user = await makeUser('card1', UserRole.USER)
      const code = await issue(place)

      const res = await cards.claim(user, code, NOW)
      expect(res.data).toMatchObject({ businessId: biz, placeId: place, status: 'APPROVED' })
      const m = await prisma.businessMembership.findUniqueOrThrow({ where: { businessId_userId: { businessId: biz, userId: user } } })
      expect(m).toMatchObject({ role: BusinessRole.OWNER, status: 'ACTIVE', source: 'CARD' })
      expect((await prisma.user.findUniqueOrThrow({ where: { id: user } })).role).toBe(UserRole.PLACE_OWNER)
      expect(await prisma.claimRequest.findUniqueOrThrow({ where: { id: res.data.claimId } })).toMatchObject({ channel: ClaimChannel.CARD, status: ClaimStatus.APPROVED })
      expect((await prisma.business.findUniqueOrThrow({ where: { id: biz } })).verification).toBe(VerificationStatus.VERIFIED)
      expect((await businesses.mine(user)).items.map((i) => i.business.id)).toEqual([biz])

      // Single use.
      const second = await makeUser('card2', UserRole.USER)
      await expect(cards.claim(second, code, NOW)).rejects.toBeInstanceOf(BadRequestException)
    })

    it('a second account redeeming a different card for the same shop becomes Admin, and an existing member gets a 409 without burning the code', async () => {
      const biz = await makeBusiness('Carded2', BusinessStatus.ACTIVE, VerificationStatus.UNVERIFIED)
      const place = await makePlace(biz, 'C2')
      const first = await makeUser('card3', UserRole.USER)
      const second = await makeUser('card4', UserRole.USER)
      await cards.claim(first, await issue(place), NOW)
      await cards.claim(second, await issue(place), NOW)
      const m = await prisma.businessMembership.findUniqueOrThrow({ where: { businessId_userId: { businessId: biz, userId: second } } })
      expect(m.role).toBe(BusinessRole.ADMIN)

      const again = await issue(place)
      await expect(cards.claim(first, again, NOW)).rejects.toBeInstanceOf(ConflictException)
      expect((await prisma.claimCode.findUniqueOrThrow({ where: { codeHash: hashClaimCode(again) } })).usedAt).toBeNull()
    })

    it('refuses an unknown or expired code with the same 400', async () => {
      const biz = await makeBusiness('Carded3', BusinessStatus.ACTIVE, VerificationStatus.UNVERIFIED)
      const place = await makePlace(biz, 'C3')
      const user = await makeUser('card5', UserRole.USER)
      const expired = generateClaimCode()
      await prisma.claimCode.create({ data: { codeHash: hashClaimCode(expired), placeId: place, expiresAt: new Date(NOW.getTime() - 1000) } })
      await expect(cards.claim(user, expired, NOW)).rejects.toThrow('Invalid or expired code')
      await expect(cards.claim(user, generateClaimCode(), NOW)).rejects.toThrow('Invalid or expired code')
      await expect(cards.claim(user, 'bad', NOW)).rejects.toBeInstanceOf(BadRequestException)
    })
  })
})
