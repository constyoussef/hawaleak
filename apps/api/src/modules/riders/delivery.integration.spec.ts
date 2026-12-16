import { randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { PrismaPg } from '@prisma/adapter-pg'
import { AreaStatus, PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import type { PrismaService } from '../../prisma.service'
import { BusinessAccess } from '../business/business-access.service'
import { AdminDeliveryService } from './admin-delivery.service'
import { DeliveryDispatchService } from './delivery-dispatch.service'
import { DeliveryRequestsService } from './delivery-requests.service'
import { RiderTasksService } from './rider-tasks.service'
import { codeOf } from './testing/delivery-fixtures'

/**
 * Delivery requests against a REAL Postgres (delivery-plan 9.2 and 14, ADR-056).
 * The unit specs run the same services on an in-memory fake; only a database
 * can prove the partial unique indexes, the check constraints, the pre-flight
 * and the row-lock behind the accept race. This file does.
 *
 * Same rules as the usage integration spec (docs/ai/testing-policy.md): it runs
 * only when `TEST_DATABASE_URL` is set (CI sets it, with REQUIRE_INTEGRATION_DB=1),
 * it refuses anything but a local throwaway database, it never reads `.env`, and
 * it creates and removes only its own rows (it shares the database with the other
 * integration specs, so it never wipes a whole table).
 *
 * `DELIVERY_IT_REPEAT` (default 50) is how many times each race is repeated.
 */

const TEST_URL = process.env.TEST_DATABASE_URL
const REQUIRED = process.env.REQUIRE_INTEGRATION_DB === '1'
const REPEAT = Math.max(1, Number(process.env.DELIVERY_IT_REPEAT) || 50)

/** Throws unless `raw` is a throwaway local database. Returns the URL to use. */
function assertSafeTestDatabaseUrl(raw: string | undefined, shared: string | undefined = process.env.DATABASE_URL): string {
  if (!raw) throw new Error('TEST_DATABASE_URL is not set')
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('TEST_DATABASE_URL is not a URL')
  }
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

describe('delivery integration test database guard (no database needed)', () => {
  it.each([
    ['unset', undefined],
    ['a remote host', 'postgresql://u:p@db.example.com:5432/hawaleak_test'],
    ['a database name without "test"', 'postgresql://u:p@localhost:5432/hawaleak'],
  ])('refuses %s', (_name, raw) => {
    expect(() => assertSafeTestDatabaseUrl(raw as string | undefined, undefined)).toThrow()
  })

  it('CI cannot silently skip the database suite', () => {
    if (REQUIRED) expect(TEST_URL).toBeTruthy()
  })
})

// ---------------------------------------------------------------------------

const suite = TEST_URL || REQUIRED ? describe : describe.skip

suite('delivery requests on a real Postgres', () => {
  jest.setTimeout(300_000)

  const suffix = randomUUID().slice(0, 8)
  let pool: Pool // the services' connections
  let raw: Pool // direct SQL, to see database errors with their SQLSTATE and constraint name
  let p: PrismaClient
  let requests: DeliveryRequestsService
  let dispatch: DeliveryDispatchService
  let riderTasks: RiderTasksService
  let admin: AdminDeliveryService

  let AREA: string
  let CATEGORY: string
  let BUSINESS: string
  let P1: string
  let P2: string
  let SHOP: string
  let STAFF: string
  const riders: { id: string; userId: string }[] = []
  const userIds: string[] = []

  const newUser = async (_tag: string) => {
    // Unique phones, in the shape of a normalised Egyptian mobile (the column is just text).
    const phone = `+201${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`
    const u = await p.user.create({ data: { phone, password: 'x' }, select: { id: true } })
    userIds.push(u.id)
    return u.id
  }
  const newRider = async () => {
    const userId = await newUser('r')
    const r = await p.riderProfile.create({
      data: { userId, displayName: `Rider ${riders.length}`, status: 'ACTIVE', available: true, mustChangePassword: false, createdById: STAFF },
      select: { id: true },
    })
    riders.push({ id: r.id, userId })
    return { id: r.id, userId }
  }
  const ctxOf = (r: { id: string; userId: string }) => ({ id: r.id, userId: r.userId, displayName: 'R', mustChangePassword: false })

  /** A request row straight into the table. */
  const seedRequest = (over: Record<string, unknown> = {}) =>
    p.deliveryRequest.create({
      data: {
        source: 'BUSINESS_MANUAL',
        requesterUserId: SHOP,
        requesterBusinessId: BUSINESS,
        requesterPlaceId: P1,
        pickupPlaceId: P1,
        pickupLabel: 'Pickup',
        pickupLat: 30,
        pickupLng: 31,
        dropoffLabel: 'Drop',
        dropoffLat: 30.01,
        dropoffLng: 31.01,
        recipientName: 'Ahmed',
        recipientPhone: '+201012345678',
        cargoDescription: 'Bags',
        ...over,
      },
      select: { id: true },
    })

  /** An OFFERING request with an open offer to each of the given riders. */
  const seedOffering = async (rs: { id: string }[]) => {
    const req = await seedRequest({ status: 'OFFERING', round: rs.length })
    const now = Date.now()
    await p.deliveryOffer.createMany({
      data: rs.map((r, i) => ({ requestId: req.id, riderId: r.id, round: i + 1, offeredAt: new Date(now - 1000), expiresAt: new Date(now + 600_000) })),
    })
    const offers = await p.deliveryOffer.findMany({ where: { requestId: req.id } })
    return { requestId: req.id, offerOf: (riderId: string) => offers.find((o) => o.riderId === riderId)!.id }
  }

  /** Frees the riders and closes the request, so the next round starts clean. */
  const finish = async (requestId: string) => {
    await p.deliveryTask.updateMany({ where: { requestId, status: { in: ['ASSIGNED', 'AT_PICKUP', 'PICKED_UP', 'AT_DROPOFF'] } }, data: { status: 'CANCELLED' } })
    await p.deliveryRequest.update({ where: { id: requestId }, data: { status: 'CANCELLED' } })
  }

  beforeAll(async () => {
    const url = assertSafeTestDatabaseUrl(TEST_URL)
    pool = new Pool({ connectionString: url, max: 14 })
    raw = new Pool({ connectionString: url, max: 3 })
    p = new PrismaClient({ adapter: new PrismaPg(pool) })
    const db = p as unknown as PrismaService
    riderTasks = new RiderTasksService(db)
    dispatch = new DeliveryDispatchService(db, riderTasks)
    requests = new DeliveryRequestsService(db, new BusinessAccess(db), dispatch)
    admin = new AdminDeliveryService(db)

    AREA = (
      await p.area.create({
        data: { slug: `dl-${suffix}`, slugAr: `dl-ar-${suffix}`, nameAr: 'منطقة', nameEn: 'Area', lat: 30, lng: 31, radiusKm: 5, status: AreaStatus.LIVE },
        select: { id: true },
      })
    ).id
    CATEGORY = (
      await p.category.create({
        data: { slug: `dl-cat-${suffix}`, nameAr: 'ت', nameEn: 'T', pluralAr: 'ت', pluralEn: 'Ts', icon: 'help', colorKey: 'teal' },
        select: { id: true },
      })
    ).id
    BUSINESS = (
      await p.business.create({
        data: { name: `DL business ${suffix}`, primaryCategoryId: CATEGORY, status: 'ACTIVE', verification: 'VERIFIED' },
        select: { id: true },
      })
    ).id
    const place = async (name: string) =>
      (await p.place.create({ data: { name: `${name} ${suffix}`, categoryId: CATEGORY, areaId: AREA, lat: 30, lng: 31, businessId: BUSINESS, phone: '+201000000009' }, select: { id: true } })).id
    P1 = await place('DL P1')
    P2 = await place('DL P2')
    STAFF = await newUser('s')
    SHOP = await newUser('o')
    await p.businessMembership.create({ data: { businessId: BUSINESS, userId: SHOP, role: 'OWNER', source: 'ADMIN' } })
    for (let i = 0; i < 10; i++) await newRider()
  })

  afterAll(async () => {
    if (!p) return // the guard refused: nothing was created
    try {
      const reqs = await p.deliveryRequest.findMany({ where: { OR: [{ pickupPlaceId: { in: [P1, P2].filter(Boolean) } }, { requesterUserId: { in: userIds } }] }, select: { id: true } })
      const ids = reqs.map((r) => r.id)
      if (ids.length) {
        await p.auditEvent.deleteMany({ where: { entityType: 'DeliveryRequest', entityId: { in: ids } } })
        await p.deliveryOffer.deleteMany({ where: { requestId: { in: ids } } })
        await p.deliveryTask.deleteMany({ where: { requestId: { in: ids } } })
        await p.deliveryRequest.deleteMany({ where: { id: { in: ids } } })
      }
      await p.deliveryTask.deleteMany({ where: { pickupPlaceId: { in: [P1, P2].filter(Boolean) } } })
      if (riders.length) await p.riderProfile.deleteMany({ where: { id: { in: riders.map((r) => r.id) } } })
      if (BUSINESS) await p.businessMembership.deleteMany({ where: { businessId: BUSINESS } })
      await p.place.deleteMany({ where: { id: { in: [P1, P2].filter(Boolean) } } })
      if (BUSINESS) await p.business.deleteMany({ where: { id: BUSINESS } })
      if (CATEGORY) await p.category.deleteMany({ where: { id: CATEGORY } })
      if (AREA) await p.area.deleteMany({ where: { id: AREA } })
      if (userIds.length) await p.user.deleteMany({ where: { id: { in: userIds } } })
    } finally {
      await p.$disconnect()
      await raw.end()
    }
  })

  // --- (c) the database refuses a bad row even without the service -------------------

  describe('indexes and checks refuse bad rows (direct SQL)', () => {
    /** The error the database raises for a statement, with its SQLSTATE and constraint or index name. */
    const refused = async (sql: string, params: unknown[] = []) => {
      try {
        await raw.query(sql, params)
      } catch (e) {
        const err = e as { code?: string; constraint?: string }
        return { code: err.code, constraint: err.constraint }
      }
      return null
    }
    const UNIQUE = '23505'
    const CHECK = '23514'

    const insertTask = (id: string, requestId: string | null, riderId: string | null, status: string) =>
      raw.query(
        `INSERT INTO "DeliveryTask" ("id","pickupPlaceId","dropoffLabel","dropoffLat","dropoffLng","status","riderId","createdById","requestId","updatedAt")
         VALUES ($1,$2,'d',30,31,$3::"DeliveryTaskStatus",$4,$5,$6,now())`,
        [id, P1, status, riderId, STAFF, requestId],
      )
    const insertOffer = (requestId: string, riderId: string, round: number, status: string, expiresAtSql = "now() + interval '1 minute'") =>
      raw.query(
        `INSERT INTO "DeliveryOffer" ("id","requestId","riderId","round","status","offeredAt","expiresAt")
         VALUES ($1,$2,$3,$4,$5::"DeliveryOfferStatus",now(),${expiresAtSql})`,
        [`o-${randomUUID()}`, requestId, riderId, round, status],
      )

    it('one active task per rider', async () => {
      const r = riders[0]
      const a = (await seedRequest()).id
      const b = (await seedRequest()).id
      await insertTask(`t-${randomUUID()}`, a, r.id, 'ASSIGNED')
      expect(await refused(`INSERT INTO "DeliveryTask" ("id","pickupPlaceId","dropoffLabel","dropoffLat","dropoffLng","status","riderId","createdById","requestId","updatedAt") VALUES ($1,$2,'d',30,31,'AT_PICKUP',$3,$4,$5,now())`, [`t-${randomUUID()}`, P1, r.id, STAFF, b])).toEqual({
        code: UNIQUE,
        constraint: 'delivery_task_one_active_per_rider',
      })
      // a finished or released task does not count
      await expect(insertTask(`t-${randomUUID()}`, b, r.id, 'RELEASED')).resolves.toBeDefined()
      await finish(a)
      await finish(b)
    })

    it('one live task per request, and a closed attempt does not count', async () => {
      const r0 = riders[1]
      const r1 = riders[2]
      const req = (await seedRequest()).id
      await insertTask(`t-${randomUUID()}`, req, r0.id, 'RELEASED')
      await insertTask(`t-${randomUUID()}`, req, r0.id, 'DELIVERED')
      await insertTask(`t-${randomUUID()}`, req, r0.id, 'ASSIGNED')
      expect(await refused(`INSERT INTO "DeliveryTask" ("id","pickupPlaceId","dropoffLabel","dropoffLat","dropoffLng","status","riderId","createdById","requestId","updatedAt") VALUES ($1,$2,'d',30,31,'ASSIGNED',$3,$4,$5,now())`, [`t-${randomUUID()}`, P1, r1.id, STAFF, req])).toEqual({
        code: UNIQUE,
        constraint: 'delivery_task_one_live_per_request',
      })
      await finish(req)
    })

    it('an active task needs a rider', async () => {
      const req = (await seedRequest()).id
      expect(await refused(`INSERT INTO "DeliveryTask" ("id","pickupPlaceId","dropoffLabel","dropoffLat","dropoffLng","status","riderId","createdById","requestId","updatedAt") VALUES ($1,$2,'d',30,31,'PICKED_UP',NULL,$3,$4,now())`, [`t-${randomUUID()}`, P1, STAFF, req])).toEqual({
        code: CHECK,
        constraint: 'delivery_task_active_has_rider',
      })
      await expect(raw.query(`INSERT INTO "DeliveryTask" ("id","pickupPlaceId","dropoffLabel","dropoffLat","dropoffLng","status","riderId","createdById","updatedAt") VALUES ($1,$2,'d',30,31,'SEARCHING_RIDER',NULL,$3,now())`, [`t-${randomUUID()}`, P1, STAFF])).resolves.toBeDefined()
    })

    it('one accepted offer per request', async () => {
      const req = (await seedRequest({ status: 'ACTIVE' })).id
      await insertOffer(req, riders[3].id, 1, 'ACCEPTED')
      await insertOffer(req, riders[4].id, 2, 'RELEASED')
      expect(await refused(`INSERT INTO "DeliveryOffer" ("id","requestId","riderId","round","status","offeredAt","expiresAt") VALUES ($1,$2,$3,3,'ACCEPTED',now(),now() + interval '1 minute')`, [`o-${randomUUID()}`, req, riders[5].id])).toEqual({
        code: UNIQUE,
        constraint: 'delivery_offer_one_accepted',
      })
    })

    it('one open offer per request and rider', async () => {
      const req = (await seedRequest({ status: 'OFFERING' })).id
      await insertOffer(req, riders[3].id, 1, 'OFFERED')
      await insertOffer(req, riders[3].id, 2, 'DECLINED')
      expect(await refused(`INSERT INTO "DeliveryOffer" ("id","requestId","riderId","round","status","offeredAt","expiresAt") VALUES ($1,$2,$3,3,'OFFERED',now(),now() + interval '1 minute')`, [`o-${randomUUID()}`, req, riders[3].id])).toEqual({
        code: UNIQUE,
        constraint: 'delivery_offer_one_open_per_rider',
      })
    })

    it('an offer expires after it was made', async () => {
      const req = (await seedRequest({ status: 'OFFERING' })).id
      expect(await refused(`INSERT INTO "DeliveryOffer" ("id","requestId","riderId","round","status","offeredAt","expiresAt") VALUES ($1,$2,$3,1,'OFFERED',now(),now() - interval '1 second')`, [`o-${randomUUID()}`, req, riders[3].id])).toEqual({
        code: CHECK,
        constraint: 'delivery_offer_expires_after_offered',
      })
    })

    it('request idempotency: one request per requester and key', async () => {
      const key = `key-${randomUUID()}`
      await seedRequest({ idempotencyKey: key })
      await expect(seedRequest({ idempotencyKey: key })).rejects.toThrow()
      expect(await refused(`INSERT INTO "DeliveryRequest" ("id","source","requesterUserId","pickupPlaceId","pickupLabel","pickupLat","pickupLng","dropoffLabel","dropoffLat","dropoffLng","cargoDescription","idempotencyKey","updatedAt") VALUES ($1,'ADMIN',$2,$3,'x',30,31,'d',30,31,'c',$4,now())`, [`r-${randomUUID()}`, SHOP, P1, key])).toEqual({
        code: UNIQUE,
        constraint: 'DeliveryRequest_requesterUserId_idempotencyKey_key',
      })
      // the same key for another requester is fine; no key at all can repeat
      await expect(seedRequest({ idempotencyKey: key, requesterUserId: STAFF, source: 'ADMIN', requesterBusinessId: null, requesterPlaceId: null })).resolves.toBeDefined()
      await seedRequest()
      await expect(seedRequest()).resolves.toBeDefined()
    })

    const insertRequest = (cols: Record<string, string | number | null>) => {
      const base: Record<string, string | number | null> = {
        id: `r-${randomUUID()}`,
        source: 'BUSINESS_MANUAL',
        requesterUserId: SHOP,
        requesterBusinessId: BUSINESS,
        requesterPlaceId: P1,
        pickupPlaceId: P1,
        pickupLabel: 'x',
        pickupLat: 30,
        pickupLng: 31,
        dropoffLabel: 'd',
        dropoffLat: 30,
        dropoffLng: 31,
        cargoDescription: 'c',
        ...cols,
      }
      const names = Object.keys(base)
      const values = names.map((_, i) => (names[i] === 'source' ? `$${i + 1}::"DeliveryRequestSource"` : `$${i + 1}`))
      return refused(`INSERT INTO "DeliveryRequest" (${names.map((n) => `"${n}"`).join(',')},"updatedAt") VALUES (${values.join(',')},now())`, Object.values(base))
    }

    it('a good request row goes in (the control for the refusals below)', async () => {
      expect(await insertRequest({})).toBeNull()
    })

    it.each([
      ['a negative fee', { feeGrossPiasters: -1 }, 'delivery_request_money'],
      ['a commission above the fee', { feeGrossPiasters: 1000, commissionPiasters: 1001 }, 'delivery_request_money'],
      ['a negative commission', { feeGrossPiasters: 1000, commissionPiasters: -1 }, 'delivery_request_money'],
      ['commission bps above 10000', { feeGrossPiasters: 1000, commissionBps: 10001 }, 'delivery_request_money'],
      ['negative goods cash', { goodsCashPiasters: -5, cashToCollectPiasters: 0 }, 'delivery_request_money'],
      ['cash to collect below goods cash', { goodsCashPiasters: 500, cashToCollectPiasters: 400 }, 'delivery_request_money'],
      ['an ADMIN request with a business', { source: 'ADMIN' }, 'delivery_request_requester_per_source'],
      ['a BUSINESS_MANUAL request with no branch', { requesterPlaceId: null }, 'delivery_request_requester_per_source'],
      ['a BUSINESS_MANUAL request with no business', { requesterBusinessId: null }, 'delivery_request_requester_per_source'],
      ['a CUSTOMER_REQUEST with a business', { source: 'CUSTOMER_REQUEST' }, 'delivery_request_requester_per_source'],
      ['a BUSINESS_ORDER with no order', { source: 'BUSINESS_ORDER' }, 'delivery_request_requester_per_source'],
      ['a masked recipient that still has a name', { recipientName: 'Ahmed', recipientMaskedAt: '2026-12-16T10:00:00Z' }, 'delivery_request_masked_recipient'],
      ['a masked recipient that still has a phone', { recipientPhone: '+201012345678', recipientMaskedAt: '2026-12-16T10:00:00Z' }, 'delivery_request_masked_recipient'],
    ] as const)('refuses %s', async (_name, cols, constraint) => {
      const err = await insertRequest({ ...cols } as Record<string, string | number | null>)
      expect(err).toEqual({ code: CHECK, constraint })
    })

    it('accepts the legal combinations', async () => {
      expect(await insertRequest({ source: 'ADMIN', requesterBusinessId: null, requesterPlaceId: null })).toBeNull()
      expect(await insertRequest({ source: 'CUSTOMER_REQUEST', requesterBusinessId: null, requesterPlaceId: null })).toBeNull()
      expect(await insertRequest({ source: 'BUSINESS_ORDER', orderId: 'order-1' })).toBeNull()
      expect(await insertRequest({ feeGrossPiasters: 3500, commissionBps: 1500, commissionPiasters: 525, goodsCashPiasters: 12000, cashToCollectPiasters: 15500 })).toBeNull()
      expect(await insertRequest({ recipientName: null, recipientPhone: null, recipientMaskedAt: '2026-12-16T10:00:00Z' })).toBeNull()
    })
  })

  // --- the migration's own pre-flight ---------------------------------------------------

  describe('migration pre-flight', () => {
    const dir = join(__dirname, '../../../prisma/migrations')
    const sql = readFileSync(join(dir, readdirSync(dir).find((d) => d.endsWith('_delivery_requests_core'))!, 'migration.sql'), 'utf8')
    const preflight = /DO \$\$[\s\S]*?END \$\$;/.exec(sql)![0]

    it('stops when a rider has two active tasks, and passes on clean data', async () => {
      const c = await raw.connect()
      try {
        await c.query('BEGIN')
        await c.query('DROP INDEX "delivery_task_one_active_per_rider"')
        await c.query(`INSERT INTO "DeliveryTask" ("id","pickupPlaceId","dropoffLabel","dropoffLat","dropoffLng","status","riderId","createdById","updatedAt") VALUES ('pf-1',$1,'d',30,31,'ASSIGNED',$2,$3,now()), ('pf-2',$1,'d',30,31,'AT_PICKUP',$2,$3,now())`, [P1, riders[6].id, STAFF])
        await expect(c.query(preflight)).rejects.toThrow(/more than one active task/)
        await c.query('ROLLBACK')

        await c.query('BEGIN')
        await c.query('ALTER TABLE "DeliveryTask" DROP CONSTRAINT "delivery_task_active_has_rider"')
        await c.query(`INSERT INTO "DeliveryTask" ("id","pickupPlaceId","dropoffLabel","dropoffLat","dropoffLng","status","riderId","createdById","updatedAt") VALUES ('pf-3',$1,'d',30,31,'ASSIGNED',NULL,$2,now())`, [P1, STAFF])
        await expect(c.query(preflight)).rejects.toThrow(/no rider/)
        await c.query('ROLLBACK')

        await c.query('BEGIN')
        await expect(c.query(preflight)).resolves.toBeDefined()
        await c.query('ROLLBACK')
      } finally {
        await c.query('ROLLBACK').catch(() => undefined)
        c.release()
      }
    })
  })

  // --- (a) the accept race --------------------------------------------------------------

  describe('10 riders accept at once', () => {
    it(`exactly one 200, nine OFFER_TAKEN, one task, one accepted offer (x${REPEAT})`, async () => {
      const ten = riders.slice(0, 10)
      for (let i = 0; i < REPEAT; i++) {
        const { requestId, offerOf } = await seedOffering(ten)
        const codes = await Promise.all(ten.map((r) => codeOf(dispatch.accept(ctxOf(r), offerOf(r.id)))))
        expect(codes.filter((c) => c === 'OK')).toHaveLength(1)
        expect(codes.filter((c) => c === 'OFFER_TAKEN')).toHaveLength(9)
        const tasks = await p.deliveryTask.findMany({ where: { requestId } })
        expect(tasks).toHaveLength(1)
        expect(tasks[0].status).toBe('ASSIGNED')
        const offers = await p.deliveryOffer.findMany({ where: { requestId } })
        expect(offers.filter((o) => o.status === 'ACCEPTED')).toHaveLength(1)
        expect(offers.filter((o) => o.status === 'WITHDRAWN')).toHaveLength(9)
        expect(offers.find((o) => o.status === 'ACCEPTED')!.riderId).toBe(tasks[0].riderId)
        expect((await p.deliveryRequest.findUniqueOrThrow({ where: { id: requestId } })).status).toBe('ACTIVE')
        // the losers left no trace: one assignment event, no other task, no history for them
        expect(await p.deliveryRequestEvent.count({ where: { requestId, action: 'delivery_task.assigned' } })).toBe(1)
        expect(await p.deliveryStatusHistory.count({ where: { taskId: tasks[0].id } })).toBe(1)
        await finish(requestId)
      }
    })

    it('the winner retrying gets the same task with 200', async () => {
      const [a, b] = riders
      const { requestId, offerOf } = await seedOffering([a, b])
      const first = await dispatch.accept(ctxOf(a), offerOf(a.id))
      const again = await dispatch.accept(ctxOf(a), offerOf(a.id))
      expect(again.data.id).toBe(first.data.id)
      expect(await codeOf(dispatch.accept(ctxOf(b), offerOf(b.id)))).toBe('OFFER_TAKEN')
      await finish(requestId)
    })

    it('the same rider accepting two offers on two requests at once gets one task (RIDER_BUSY for the other)', async () => {
      for (let i = 0; i < REPEAT; i++) {
        const r = riders[7]
        const a = await seedOffering([r])
        const b = await seedOffering([r])
        const codes = await Promise.all([codeOf(dispatch.accept(ctxOf(r), a.offerOf(r.id))), codeOf(dispatch.accept(ctxOf(r), b.offerOf(r.id)))])
        expect(codes.sort()).toEqual(['OK', 'RIDER_BUSY'])
        expect(await p.deliveryTask.count({ where: { riderId: r.id, status: 'ASSIGNED' } })).toBe(1)
        await finish(a.requestId)
        await finish(b.requestId)
      }
    })

    it(`an accept racing a staff cancel ends consistent: cancelled, no live task (x${Math.min(REPEAT, 20)})`, async () => {
      for (let i = 0; i < Math.min(REPEAT, 20); i++) {
        const r = riders[8]
        const { requestId, offerOf } = await seedOffering([r])
        await Promise.all([codeOf(dispatch.accept(ctxOf(r), offerOf(r.id))), codeOf(requests.cancelForAdmin(STAFF, requestId, 'staff cancel in a race'))])
        const req = await p.deliveryRequest.findUniqueOrThrow({ where: { id: requestId } })
        expect(req.status).toBe('CANCELLED')
        expect(await p.deliveryTask.count({ where: { requestId, status: { in: ['ASSIGNED', 'AT_PICKUP', 'PICKED_UP', 'AT_DROPOFF'] } } })).toBe(0)
      }
    })
  })

  // --- (b) parallel assigns to one rider ---------------------------------------------------

  describe('parallel assigns of requests to one rider', () => {
    it(`two staff overrides to one rider: one wins, one RIDER_BUSY (x${REPEAT})`, async () => {
      const r = riders[9]
      for (let i = 0; i < REPEAT; i++) {
        const a = (await seedRequest()).id
        const b = (await seedRequest()).id
        const codes = await Promise.all([a, b].map((id) => codeOf(dispatch.assignOverride(STAFF, id, r.id, 'agreed by phone'))))
        expect(codes.sort()).toEqual(['OK', 'RIDER_BUSY'])
        expect(await p.deliveryTask.count({ where: { riderId: r.id, status: 'ASSIGNED' } })).toBe(1)
        await finish(a)
        await finish(b)
      }
    })

    it('five requests at once to one rider: one winner', async () => {
      const r = riders[9]
      const ids = await Promise.all(Array.from({ length: 5 }, () => seedRequest().then((x) => x.id)))
      const codes = await Promise.all(ids.map((id) => codeOf(dispatch.assignOverride(STAFF, id, r.id, 'agreed by phone'))))
      expect(codes.filter((c) => c === 'OK')).toHaveLength(1)
      expect(codes.filter((c) => c === 'RIDER_BUSY')).toHaveLength(4)
      for (const id of ids) await finish(id)
    })

    it('a live task that the service did not see is caught by the index, as a 409', async () => {
      const req = (await seedRequest()).id
      await raw.query(
        `INSERT INTO "DeliveryTask" ("id","pickupPlaceId","dropoffLabel","dropoffLat","dropoffLng","status","riderId","createdById","requestId","updatedAt") VALUES ($1,$2,'d',30,31,'ASSIGNED',$3,$4,$5,now())`,
        [`t-${randomUUID()}`, P1, riders[5].id, STAFF, req],
      )
      expect(await codeOf(dispatch.assignOverride(STAFF, req, riders[6].id, 'agreed by phone'))).toBe('REQUEST_CHANGED')
      await finish(req)
    })
  })

  // --- the whole flow -----------------------------------------------------------------------

  describe('the flow end to end', () => {
    const body = (over: Record<string, unknown> = {}) => ({
      placeId: P1,
      dropoff: { label: 'Building 12', lat: 30.01, lng: 31.01 },
      recipient: { name: 'Ahmed', phone: '010 1234 5678' },
      cargo: { description: 'Two bags' },
      ...over,
    })
    const evt = (type: string) => ({ type, clientEventId: `evt-${type}-${randomUUID().slice(0, 8)}`, deviceAt: new Date().toISOString() }) as never

    it('shop creates, staff offers, rider accepts and delivers; the shop sees the first name only', async () => {
      const r = riders[0]
      const created = await requests.createForBusiness(SHOP, BUSINESS, `k-${randomUUID()}`, body() as never)
      expect(created.created).toBe(true)
      const id = created.data.id
      await dispatch.offer(STAFF, id, r.id)
      const offer = (await dispatch.listOffers(ctxOf(r))).items.find((o) => o.requestId === id)!
      expect(offer).toBeDefined()
      expect(JSON.stringify(offer)).not.toContain('Ahmed')
      const task = await dispatch.accept(ctxOf(r), offer.id)
      expect(task.data.recipient).toBeNull()
      for (const t of ['AT_PICKUP', 'PICKED_UP']) await riderTasks.event(ctxOf(r), task.data.id, evt(t))
      expect((await riderTasks.get(ctxOf(r), task.data.id)).data.recipient).toEqual({ name: 'Ahmed', phone: '+201012345678' })
      for (const t of ['AT_DROPOFF', 'DELIVERED']) await riderTasks.event(ctxOf(r), task.data.id, evt(t))
      const shop = (await requests.getForBusiness(SHOP, BUSINESS, id)).data
      expect(shop.status).toBe('COMPLETED')
      expect(shop.rider?.firstName).toBe('Rider')
      expect(shop.timeline?.map((t) => t.action)).toEqual(['delivery_request.created', 'delivery_offer.created', 'delivery_task.assigned', 'delivery.completed'])
      expect(await p.auditEvent.count({ where: { entityType: 'DeliveryRequest', entityId: id } })).toBe(4)
    })

    it('the same key ten times at once makes one request', async () => {
      const key = `k-${randomUUID()}`
      const out = await Promise.all(Array.from({ length: 10 }, () => requests.createForBusiness(SHOP, BUSINESS, key, body() as never)))
      expect(new Set(out.map((o) => o.data.id)).size).toBe(1)
      expect(out.filter((o) => o.created)).toHaveLength(1)
      await finish(out[0].data.id)
    })

    it('the same key with another body is DUPLICATE_REQUEST', async () => {
      const key = `k-${randomUUID()}`
      const first = await requests.createForBusiness(SHOP, BUSINESS, key, body() as never)
      expect(await codeOf(requests.createForBusiness(SHOP, BUSINESS, key, body({ placeId: P2 }) as never))).toBe('DUPLICATE_REQUEST')
      await finish(first.data.id)
    })

    it('offer expiry: lazily on read, and by the job sweep', async () => {
      const r = riders[1]
      const a = await seedOffering([r])
      await p.deliveryOffer.updateMany({ where: { requestId: a.requestId }, data: { expiresAt: new Date(Date.now() - 1000), offeredAt: new Date(Date.now() - 60_000) } })
      expect((await requests.getForAdmin(a.requestId)).data.status).toBe('PENDING') // lazy
      expect((await p.deliveryOffer.findFirstOrThrow({ where: { requestId: a.requestId } })).status).toBe('EXPIRED')

      const b = await seedOffering([r])
      await p.deliveryOffer.updateMany({ where: { requestId: b.requestId }, data: { expiresAt: new Date(Date.now() - 1000), offeredAt: new Date(Date.now() - 60_000) } })
      expect(await dispatch.expireDue({ scope: { requestId: b.requestId } })).toBe(1)
      expect(await dispatch.expireDue({ scope: { requestId: b.requestId } })).toBe(0)
      expect((await p.deliveryRequest.findUniqueOrThrow({ where: { id: b.requestId } })).status).toBe('PENDING')
      await finish(a.requestId)
      await finish(b.requestId)
    })

    it('unassign, reassign and rider release leave one live task and a closed history', async () => {
      const [r1, r2, r3] = riders.slice(2, 5)
      const req = (await seedRequest()).id
      await dispatch.assignOverride(STAFF, req, r1.id, 'agreed by phone')
      await dispatch.reassign(STAFF, req, r2.id, 'r1 is late')
      const t2 = await p.deliveryTask.findFirstOrThrow({ where: { requestId: req, riderId: r2.id } })
      expect(t2.attempt).toBe(2)
      await dispatch.release(ctxOf(r2), t2.id, { reason: 'bike broke down', clientEventId: `rel-${randomUUID().slice(0, 8)}` })
      expect((await p.deliveryRequest.findUniqueOrThrow({ where: { id: req } })).status).toBe('PENDING')
      expect(await codeOf(dispatch.offer(STAFF, req, r2.id))).toBe('RIDER_EXCLUDED')
      await dispatch.assignOverride(STAFF, req, r3.id, 'agreed by phone')
      const tasks = await p.deliveryTask.findMany({ where: { requestId: req }, orderBy: { attempt: 'asc' } })
      expect(tasks.map((t) => t.status)).toEqual(['RELEASED', 'RELEASED', 'ASSIGNED'])
      expect(await p.deliveryOffer.count({ where: { requestId: req, status: 'ACCEPTED' } })).toBe(1)
      await finish(req)
    })

    it('shop cancel before pickup works and after pickup is refused', async () => {
      const r = riders[3]
      const a = (await seedRequest()).id
      await dispatch.assignOverride(STAFF, a, r.id, 'agreed by phone')
      expect((await requests.cancelForBusiness(SHOP, BUSINESS, a, 'changed my mind')).data.status).toBe('CANCELLED')
      expect(await p.deliveryTask.count({ where: { requestId: a, status: 'CANCELLED' } })).toBe(1)

      const b = (await seedRequest()).id
      await dispatch.assignOverride(STAFF, b, r.id, 'agreed by phone')
      await p.deliveryTask.updateMany({ where: { requestId: b }, data: { status: 'PICKED_UP' } })
      expect(await codeOf(requests.cancelForBusiness(SHOP, BUSINESS, b, 'too late now'))).toBe('CANNOT_CANCEL_AFTER_PICKUP')
      expect((await requests.cancelForAdmin(STAFF, b, 'staff decision after a call')).data.status).toBe('CANCELLED')
    })

    it('old admin tasks with no request keep working next to requests', async () => {
      const r = riders[4]
      const task = await admin.create({ pickupPlaceId: P2, dropoffLabel: 'Test', dropoffLat: 30, dropoffLng: 31 }, STAFF)
      await admin.assign(task.data.id, r.id, STAFF)
      expect((await riderTasks.active(ctxOf(r))).data?.id).toBe(task.data.id)
      await admin.cancel(task.data.id, { reason: 'test finished' }, STAFF)
      expect((await admin.get(task.data.id)).data.status).toBe('CANCELLED')
    })
  })
})
