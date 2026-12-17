import 'reflect-metadata'
import { INestApplication, NotFoundException, ValidationPipe } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import { UserRole } from '@prisma/client'
import { PrismaService } from '../../../prisma.service'
import { AreaService } from '../../area/area.service'
import { CategoriesService } from '../../categories/categories.service'
import { PUBLIC_OMIT } from '../../places/place-response'
import { PlacesDiscoveryService } from '../../places/places-discovery.service'
import { PlacesService } from '../../places/places.service'
import { AiEnabledGuard } from '../ai-enabled.guard'
import { AiToolsController } from './ai-tools.controller'
import { AiToolsService } from './ai-tools.service'
import { InternalAiGuard } from './internal-ai.guard'
import { AiToolTokenService } from './tool-token'

/**
 * The five tool routes over real HTTP: the real guards, pipe, filter and
 * service, with the wrapped core services mocked.
 */

const SECRET = 't'.repeat(32)
const ENDPOINTS = ['places-search', 'places-nearby', 'place-details', 'categories-list', 'areas-resolve'] as const
const GOOD: Record<(typeof ENDPOINTS)[number], object> = {
  'places-search': { q: 'صيدلية' },
  'places-nearby': { lat: 30.7, lng: 31.8 },
  'place-details': { ids: ['clplace00001'] },
  'categories-list': {},
  'areas-resolve': {},
}
const TOOL_OF: Record<(typeof ENDPOINTS)[number], string> = {
  'places-search': 'places.search',
  'places-nearby': 'places.nearby',
  'place-details': 'places.details',
  'categories-list': 'categories.list',
  'areas-resolve': 'areas.resolve',
}

/** A public place row as the public read returns it: every column the AI must never see is here. */
export const publicRow = (over: Record<string, unknown> = {}) => ({
  id: 'clplace00001',
  name: 'صيدلية النور',
  nameAr: 'صيدلية النور',
  category: { id: 'c1', slug: 'pharmacy', nameAr: 'صيدلية', nameEn: 'Pharmacy', pluralAr: 'صيدليات', pluralEn: 'Pharmacies', icon: 'medkit', colorKey: 'teal', supportsDoctors: false },
  district: 'وسط البلد',
  address: null,
  addressAr: 'شارع الجمهورية',
  landmark: null,
  landmarkAr: 'جنب البنك',
  lat: 30.7,
  lng: 31.8,
  phone: '01000000000',
  whatsapp: null,
  openStatus: { openNow: true, closesAt: '2026-12-16T22:00:00.000Z' },
  isOpen24Hours: false,
  hasDelivery: true,
  offerings: 'x'.repeat(500),
  coverImage: 'https://img/x.jpg',
  verifiedAt: new Date('2026-12-01T10:00:00Z'),
  location: { status: 'VERIFIED', accuracyM: 5, verifiedAt: new Date() },
  // Everything below must never leave:
  rating: 4.5,
  likeCount: 3,
  saveCount: 2,
  images: ['a', 'b'],
  videoUrl: 'https://v',
  instagram: 'ig',
  facebook: 'fb',
  openHours: '9-5',
  closingDay: 'Friday',
  navigation: { lat: 1, lng: 2 },
  crowdStatus: 'BUSY',
  branchStatus: 'ACTIVE',
  areaId: 'area1',
  categoryId: 'c1',
  type: 'PHARMACY',
  attributes: { a: 1 },
  hours: [{ weekday: 0, opensMin: 540, closesMin: 1320 }],
  hoursExceptions: [{ label: 'x' }],
  acceptsCards: true,
  floor: { level: 1, label: 'First', labelAr: 'الأول' },
  unit: { label: '12', kind: 'SHOP' },
  building: { id: 'b1', name: 'B', nameAr: 'ب', street: null, streetAr: null, buildingNumber: '4', landmark: null, landmarkAr: null },
  entrance: { kind: 'MAIN', description: 'door', descriptionAr: 'الباب', stepFree: true },
  ...Object.fromEntries(Object.keys(PUBLIC_OMIT).map((k) => [k, `SECRET-${k}`])),
  ...over,
})

const AREA = {
  id: 'area1',
  slug: 'faqous',
  slugAr: 'فاقوس',
  nameAr: 'فاقوس',
  nameEn: 'Faqous',
  governorateAr: 'الشرقية',
  governorateEn: 'Sharqia',
  cityAr: null,
  cityEn: null,
  lat: 30.72,
  lng: 31.8,
  radiusKm: 8,
  launchedAt: new Date('2026-11-01T00:00:00Z'),
}

describe('AI tool routes (HTTP)', () => {
  const saved = { ...process.env }
  let app: INestApplication
  let base: string
  const tokens = new AiToolTokenService()
  const jwt = new JwtService()
  const browse = jest.fn()
  const findNearby = jest.fn()
  const findOne = jest.fn()
  const listPublic = jest.fn()
  const resolve = jest.fn()
  const list = jest.fn()
  const findUnique = jest.fn()

  beforeAll(async () => {
    process.env.AI = 'on'
    process.env.AI_TOOLS_SECRET = SECRET
    process.env.JWT_SECRET = 'j'.repeat(40)
    const mod = await Test.createTestingModule({
      controllers: [AiToolsController],
      providers: [
        AiToolTokenService,
        AiToolsService,
        InternalAiGuard,
        AiEnabledGuard,
        { provide: PrismaService, useValue: { user: { findUnique } } },
        { provide: PlacesDiscoveryService, useValue: { browse, findNearby } },
        { provide: PlacesService, useValue: { findOne } },
        { provide: CategoriesService, useValue: { listPublic } },
        { provide: AreaService, useValue: { resolve, list } },
      ],
    }).compile()
    app = mod.createNestApplication()
    // As in main.ts: the global pipe must not weaken the tool pipe.
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }))
    await app.listen(0, '127.0.0.1')
    base = await app.getUrl()
    base = base.replace('[::1]', '127.0.0.1')
  })
  afterAll(async () => {
    await app.close()
    process.env = { ...saved }
  })
  beforeEach(() => {
    process.env.AI = 'on'
    for (const f of [browse, findNearby, findOne, listPublic, resolve, list, findUnique]) f.mockReset()
    findUnique.mockResolvedValue({ role: UserRole.USER, deletedAt: null })
    browse.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10, hasMore: false, usedLocation: false })
    findNearby.mockResolvedValue({ items: [] })
    findOne.mockResolvedValue(publicRow())
    listPublic.mockResolvedValue([])
    resolve.mockResolvedValue({ area: AREA, inside: true, distanceKm: 0 })
    list.mockResolvedValue([{ ...AREA, categories: [{ slug: 'pharmacy', count: 3 }] }])
  })

  let n = 0
  const mint = (o: { userId?: string; tools?: Parameters<AiToolTokenService['mint']>[0]['tools']; runId?: string } = {}) =>
    tokens.mint({ userId: o.userId ?? 'user1', runId: o.runId ?? `run-${++n}`, conversationId: 'conv', tools: o.tools })

  async function call(endpoint: string, body: unknown, opts: { token?: string | null; run?: string; headers?: Record<string, string> } = {}) {
    const runId = opts.run ?? `run-http-${++n}`
    const token = opts.token === undefined ? mint({ runId }) : opts.token
    const res = await fetch(`${base}/internal/ai-tools/${endpoint}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        'x-ai-run-id': runId,
        ...opts.headers,
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
    return { status: res.status, body: (await res.json().catch(() => null)) as any }
  }

  describe.each(ENDPOINTS)('%s access', (endpoint) => {
    const run = 'run-access'
    const good = GOOD[endpoint]
    it('answers 200 { data } for a valid call', async () => {
      const r = await call(endpoint, good)
      expect(r.status).toBe(200)
      expect(r.body).toHaveProperty('data')
    })
    it('401 without a token', async () => {
      const r = await call(endpoint, good, { token: null })
      expect([r.status, r.body.code]).toEqual([401, 'TOOL_NOT_ALLOWED'])
    })
    it('401 for an expired token', async () => {
      const t = jwt.sign({ run, conv: 'c', tools: [TOOL_OF[endpoint]] }, { secret: SECRET, algorithm: 'HS256', issuer: 'hawaleak-api', audience: 'hawaleak-api-internal', subject: 'user1', expiresIn: -60 })
      const r = await call(endpoint, good, { token: t, run })
      expect([r.status, r.body.code]).toEqual([401, 'TOOL_NOT_ALLOWED'])
    })
    it('401 for the wrong audience (the AI-service audience)', async () => {
      const t = jwt.sign({ run, conv: 'c', tools: [TOOL_OF[endpoint]] }, { secret: SECRET, algorithm: 'HS256', issuer: 'hawaleak-api', audience: 'hawaleak-ai', subject: 'user1', expiresIn: 60 })
      const r = await call(endpoint, good, { token: t, run })
      expect([r.status, r.body.code]).toEqual([401, 'TOOL_NOT_ALLOWED'])
    })
    it('401 for a token signed with another key', async () => {
      const t = jwt.sign({ run, conv: 'c', tools: [TOOL_OF[endpoint]] }, { secret: 'k'.repeat(32), algorithm: 'HS256', issuer: 'hawaleak-api', audience: 'hawaleak-api-internal', subject: 'user1', expiresIn: 60 })
      const r = await call(endpoint, good, { token: t, run })
      expect(r.status).toBe(401)
    })
    it('403 when the token does not list this tool', async () => {
      const other = TOOL_OF[endpoint] === 'categories.list' ? 'places.search' : 'categories.list'
      const r = await call(endpoint, good, { token: mint({ runId: run, tools: [other as 'places.search'] }), run })
      expect([r.status, r.body.code]).toEqual([403, 'TOOL_NOT_ALLOWED'])
    })
    it('403 when X-AI-Run-Id differs from the token run', async () => {
      const r = await call(endpoint, good, { token: mint({ runId: 'run-a' }), run: 'run-b' })
      expect([r.status, r.body.code]).toEqual([403, 'TOOL_NOT_ALLOWED'])
    })
    it('403 for a deleted user', async () => {
      findUnique.mockResolvedValue({ role: UserRole.USER, deletedAt: new Date() })
      const r = await call(endpoint, good, { token: mint({ userId: 'deleted-user' }) })
      expect([r.status, r.body.code]).toEqual([403, 'TOOL_NOT_ALLOWED'])
    })
    it('403 for a user who is gone', async () => {
      findUnique.mockResolvedValue(null)
      const r = await call(endpoint, good, { token: mint({ userId: 'gone-user' }) })
      expect([r.status, r.body.code]).toEqual([403, 'TOOL_NOT_ALLOWED'])
    })
    it('404 when the request carries proxy headers', async () => {
      const r = await call(endpoint, good, { headers: { 'x-forwarded-for': '1.2.3.4' } })
      expect(r.status).toBe(404)
    })
    it('404 when AI is off, even with a valid token', async () => {
      process.env.AI = 'off'
      const r = await call(endpoint, good)
      expect(r.status).toBe(404)
    })
  })

  describe('input validation (400 TOOL_INPUT_INVALID)', () => {
    const bad: [string, string, object][] = [
      ['places-search', 'q of 61 characters', { q: 'a'.repeat(61) }],
      ['places-search', 'pageSize 51', { pageSize: 51 }],
      ['places-search', 'pageSize 0', { pageSize: 0 }],
      ['places-search', 'page 0', { page: 0 }],
      ['places-search', 'bad category slug', { category: 'Pharmacy!' }],
      ['places-search', 'bad area slug', { area: 'A' }],
      ['places-search', 'lat without lng', { lat: 30.7 }],
      ['places-search', 'lng without lat', { lng: 31.8 }],
      ['places-search', 'lat out of range', { lat: 91, lng: 31 }],
      ['places-search', 'openNow as a string', { openNow: 'true' }],
      ['places-search', 'unknown field', { q: 'x', type: 'PHARMACY' }],
      ['places-search', 'a number as a string', { lat: '30.7', lng: '31.8' }],
      ['places-nearby', 'no lat', { lng: 31 }],
      ['places-nearby', 'radiusKm 51', { lat: 30, lng: 31, radiusKm: 51 }],
      ['places-nearby', 'radiusKm 0.05', { lat: 30, lng: 31, radiusKm: 0.05 }],
      ['places-nearby', 'limit 51', { lat: 30, lng: 31, limit: 51 }],
      ['places-nearby', 'limit 1.5', { lat: 30, lng: 31, limit: 1.5 }],
      ['places-nearby', 'unknown field', { lat: 30, lng: 31, staff: true }],
      ['place-details', 'no ids', {}],
      ['place-details', 'empty ids', { ids: [] }],
      ['place-details', '11 ids', { ids: Array.from({ length: 11 }, (_, i) => `clplace${String(i).padStart(5, '0')}`) }],
      ['place-details', 'a bad id', { ids: ['x'] }],
      ['place-details', 'an injection id', { ids: ["clplace00001'; DROP TABLE"] }],
      ['categories-list', 'any field', { x: 1 }],
      ['areas-resolve', 'lat without lng', { lat: 30 }],
      ['areas-resolve', 'lng out of range', { lat: 30, lng: 181 }],
    ]
    it.each(bad)('%s: %s', async (endpoint, _label, body) => {
      const r = await call(endpoint, body)
      expect([r.status, r.body.code]).toEqual([400, 'TOOL_INPUT_INVALID'])
      expect(typeof r.body.message).toBe('string')
      expect(browse).not.toHaveBeenCalled()
      expect(findNearby).not.toHaveBeenCalled()
      expect(findOne).not.toHaveBeenCalled()
    })
    it('400 for a body that is not an object', async () => {
      const r = await call('places-search', '[1]')
      expect([r.status, r.body.code]).toEqual([400, 'TOOL_INPUT_INVALID'])
    })
    it('accepts the limits exactly and treats null as absent', async () => {
      await expect(call('places-search', { q: 'a'.repeat(60), pageSize: 50, lat: null, lng: null, area: null })).resolves.toMatchObject({ status: 200 })
      await expect(call('places-nearby', { lat: -90, lng: 180, radiusKm: 50, limit: 50, category: null })).resolves.toMatchObject({ status: 200 })
      await expect(call('place-details', { ids: Array.from({ length: 10 }, (_, i) => `clplace${String(i).padStart(5, '0')}`) })).resolves.toMatchObject({ status: 200 })
    })
  })

  describe('wrapping the existing services', () => {
    it('places-search calls browse as the public (no staff, no legacyOnly), with the tool defaults', async () => {
      await call('places-search', { q: 'ورق', area: 'faqous', lat: 30.7, lng: 31.8, openNow: true })
      expect(browse).toHaveBeenCalledTimes(1)
      const [q, attrs, legacyOnly, staff] = browse.mock.calls[0]
      expect(q).toMatchObject({ q: 'ورق', area: 'faqous', lat: 30.7, lng: 31.8, openNow: true, page: 1, pageSize: 10 })
      expect(q.type).toBeUndefined()
      expect([attrs, legacyOnly, staff]).toEqual([{}, false, false])
    })
    it('places-search answers { items, total, page, pageSize, hasMore, usedLocation }', async () => {
      browse.mockResolvedValue({ items: [{ ...publicRow(), match: 'offering', distanceKm: 0.449 }], total: 41, page: 2, pageSize: 10, hasMore: true, usedLocation: true })
      const r = await call('places-search', { q: 'x', page: 2 })
      expect(Object.keys(r.body.data).sort()).toEqual(['hasMore', 'items', 'page', 'pageSize', 'total', 'usedLocation'])
      expect(r.body.data).toMatchObject({ total: 41, page: 2, pageSize: 10, hasMore: true, usedLocation: true })
      expect(r.body.data.items[0]).toMatchObject({ match: 'offering', distanceKm: 0.4 })
    })
    it('places-search: an unknown area is 404 TOOL_NOT_FOUND', async () => {
      browse.mockRejectedValue(new NotFoundException('Unknown area'))
      const r = await call('places-search', { area: 'nowhere' })
      expect([r.status, r.body.code]).toEqual([404, 'TOOL_NOT_FOUND'])
    })
    it('places-nearby calls findNearby as the public with the tool defaults', async () => {
      await call('places-nearby', { lat: 30.7, lng: 31.8 })
      const [q, legacyOnly, staff] = findNearby.mock.calls[0]
      expect(q).toMatchObject({ lat: 30.7, lng: 31.8, radiusKm: 5, limit: 10 })
      expect([legacyOnly, staff]).toEqual([false, false])
    })
    it('place-details reads each id with findOne(id, false), de-duplicated, and reports the missing ones', async () => {
      findOne.mockImplementation(async (id: string) => {
        if (id === 'clmissing001') throw new NotFoundException('Place x not found')
        return publicRow({ id })
      })
      const r = await call('place-details', { ids: ['clplace00001', 'clmissing001', 'clplace00001', 'clplace00002'] })
      expect(findOne.mock.calls).toEqual([['clplace00001', false], ['clmissing001', false], ['clplace00002', false]])
      expect(r.status).toBe(200)
      expect(r.body.data.items.map((i: { id: string }) => i.id)).toEqual(['clplace00001', 'clplace00002'])
      expect(r.body.data.notFoundIds).toEqual(['clmissing001'])
    })
    it('place-details: all ids missing is 404 TOOL_NOT_FOUND', async () => {
      findOne.mockRejectedValue(new NotFoundException())
      const r = await call('place-details', { ids: ['clmissing001'] })
      expect([r.status, r.body.code]).toEqual([404, 'TOOL_NOT_FOUND'])
    })
    it('categories-list projects slug, names, plurals, keywords, supportsDoctors only', async () => {
      listPublic.mockResolvedValue([{ id: 'c1', slug: 'pharmacy', nameAr: 'صيدلية', nameEn: 'Pharmacy', pluralAr: 'صيدليات', pluralEn: 'Pharmacies', icon: 'medkit', colorKey: 'teal', sort: 1, supportsDoctors: false, keywords: ['دواء'], legacyType: 'PHARMACY', attributes: [{ key: 'k' }] }])
      const r = await call('categories-list', {})
      expect(r.body.data.items).toEqual([{ id: 'c1', slug: 'pharmacy', nameAr: 'صيدلية', nameEn: 'Pharmacy', pluralAr: 'صيدليات', pluralEn: 'Pharmacies', keywords: ['دواء'], supportsDoctors: false }])
    })
    it('areas-resolve with a point calls resolve(lat, lng); without one it lists LIVE areas (staff = false)', async () => {
      const a = await call('areas-resolve', { lat: 30.7, lng: 31.8 })
      expect(resolve).toHaveBeenCalledWith(30.7, 31.8)
      expect(a.body.data).toEqual({ resolved: { area: { ...AREA, launchedAt: '2026-11-01T00:00:00.000Z' }, inside: true, distanceKm: 0 }, areas: null })
      const b = await call('areas-resolve', {})
      expect(list).toHaveBeenCalledWith(false)
      expect(b.body.data.resolved).toBeNull()
      expect(b.body.data.areas[0]).toMatchObject({ slug: 'faqous', slugAr: 'فاقوس', categories: [{ slug: 'pharmacy', count: 3 }] })
    })
    it('an unexpected error is 500 TOOL_UPSTREAM_ERROR and leaks nothing', async () => {
      browse.mockRejectedValue(new Error('Invalid `prisma.place.findMany()` invocation: SELECT secret FROM'))
      const r = await call('places-search', { q: 'x' })
      expect([r.status, r.body.code]).toEqual([500, 'TOOL_UPSTREAM_ERROR'])
      expect(JSON.stringify(r.body)).not.toMatch(/prisma|SELECT|secret/i)
    })
    it('the 41st call of a run is 429 TOOL_RATE_LIMITED', async () => {
      const run = 'run-limit'
      const token = mint({ runId: run })
      let last
      for (let i = 0; i < 41; i++) last = await call('categories-list', {}, { token, run })
      expect([last!.status, last!.body.code]).toEqual([429, 'TOOL_RATE_LIMITED'])
    })
  })

  describe('output contains only allow-listed fields', () => {
    const ALLOWED_VIEW = ['id', 'name', 'nameAr', 'category', 'district', 'address', 'addressAr', 'landmark', 'landmarkAr', 'lat', 'lng', 'phone', 'whatsapp', 'openStatus', 'isOpen24Hours', 'hasDelivery', 'offerings', 'coverImage', 'locationStatus', 'verifiedAt', 'distanceKm', 'match', 'availability']
    const ALLOWED_DETAIL = [...ALLOWED_VIEW, 'weeklyHours', 'building', 'floor', 'unit', 'entranceDescription', 'entranceDescriptionAr', 'acceptsCards']
    const NESTED: Record<string, string[]> = {
      category: ['slug', 'nameAr', 'nameEn'],
      openStatus: ['openNow', 'closesAt', 'opensAt'],
      weeklyHours: ['weekday', 'opensMin', 'closesMin'],
      building: ['name', 'nameAr', 'street', 'streetAr', 'buildingNumber', 'landmark', 'landmarkAr'],
      floor: ['level', 'label', 'labelAr'],
      unit: ['label', 'kind'],
    }
    const NEVER = [...Object.keys(PUBLIC_OMIT), 'rating', 'likeCount', 'saveCount', 'images', 'videoUrl', 'instagram', 'facebook', 'openHours', 'closingDay', 'navigation', 'hours', 'hoursExceptions', 'crowdStatus', 'branchStatus', 'location', 'areaId', 'categoryId', 'type', 'attributes', 'icon', 'colorKey', 'id_'].filter((k) => k !== 'id_')

    /** Walks every path of an item and fails on a key outside the allow-list. */
    function assertAllowed(item: Record<string, unknown>, top: string[]) {
      for (const [k, v] of Object.entries(item)) {
        expect(top).toContain(k)
        const nested = NESTED[k]
        const objs = Array.isArray(v) ? v : v && typeof v === 'object' ? [v] : []
        for (const o of objs) for (const nk of Object.keys(o as object)) expect(nested).toContain(nk)
      }
    }

    it('places-search, places-nearby and place-details never expose a column outside the allow-list', async () => {
      browse.mockResolvedValue({ items: [{ ...publicRow(), match: 'name', distanceKm: 1.23 }], total: 1, page: 1, pageSize: 10, hasMore: false, usedLocation: true })
      findNearby.mockResolvedValue({ items: [{ ...publicRow(), distanceKm: 0.5 }] })
      const s = await call('places-search', { q: 'x', lat: 30.7, lng: 31.8 })
      const n = await call('places-nearby', { lat: 30.7, lng: 31.8 })
      const d = await call('place-details', { ids: ['clplace00001'] })
      for (const item of s.body.data.items) assertAllowed(item, ALLOWED_VIEW)
      for (const item of n.body.data.items) assertAllowed(item, ALLOWED_VIEW)
      for (const item of d.body.data.items) assertAllowed(item, ALLOWED_DETAIL)
      const all = JSON.stringify([s.body, n.body, d.body])
      for (const k of NEVER) expect(all).not.toContain(`"${k}":`)
      expect(all).not.toContain('SECRET-')
    })

    it('rounds distanceKm to 0.1, only when a distance exists, and availability is always unknown', async () => {
      browse.mockResolvedValue({
        items: [{ ...publicRow({ id: 'a' }), distanceKm: 1.2345 }, { ...publicRow({ id: 'b' }), distanceKm: 0.04 }, publicRow({ id: 'c' })],
        total: 3, page: 1, pageSize: 10, hasMore: false, usedLocation: true,
      })
      const r = await call('places-search', { lat: 30.7, lng: 31.8 })
      const [a, b, c] = r.body.data.items
      expect([a.distanceKm, b.distanceKm]).toEqual([1.2, 0])
      expect('distanceKm' in c).toBe(false)
      for (const i of r.body.data.items) expect(i.availability).toBe('unknown')
      findNearby.mockResolvedValue({ items: [{ ...publicRow(), distanceKm: 9.96 }] })
      const n = await call('places-nearby', { lat: 30.7, lng: 31.8 })
      expect(n.body.data.items[0]).toMatchObject({ distanceKm: 10, availability: 'unknown' })
      const d = await call('place-details', { ids: ['clplace00001'] })
      expect(d.body.data.items[0].availability).toBe('unknown')
      expect('distanceKm' in d.body.data.items[0]).toBe(false)
    })

    it('shapes the projection: offerings cut to 300, locationStatus from the pin, nulls for missing text', async () => {
      browse.mockResolvedValue({ items: [publicRow({ address: undefined, whatsapp: undefined })], total: 1, page: 1, pageSize: 10, hasMore: false, usedLocation: false })
      const r = await call('places-search', { q: 'x' })
      const i = r.body.data.items[0]
      expect(i.offerings).toHaveLength(300)
      expect(i).toMatchObject({ locationStatus: 'VERIFIED', verifiedAt: '2026-12-01T10:00:00.000Z', address: null, whatsapp: null, category: { slug: 'pharmacy', nameAr: 'صيدلية', nameEn: 'Pharmacy' } })
    })

    it('place-details adds weekly hours, the building ref, floor, unit and entrance hints (no ids)', async () => {
      const r = await call('place-details', { ids: ['clplace00001'] })
      expect(r.body.data.items[0]).toMatchObject({
        weeklyHours: [{ weekday: 0, opensMin: 540, closesMin: 1320 }],
        floor: { level: 1, label: 'First', labelAr: 'الأول' },
        unit: { label: '12', kind: 'SHOP' },
        entranceDescription: 'door',
        entranceDescriptionAr: 'الباب',
        acceptsCards: true,
      })
      expect(r.body.data.items[0].building).not.toHaveProperty('id')
    })
  })
  describe('security: identity, URLs, SQL and size (Phase 7)', () => {
    it('the user is the token subject and nothing in the body: a userId field is refused, never read', async () => {
      const token = mint({ userId: 'userA', runId: 'run-sec-1' })
      const r = await call('places-search', { q: 'x', userId: 'victim', sub: 'victim' }, { token, run: 'run-sec-1' })
      expect([r.status, r.body.code]).toEqual([400, 'TOOL_INPUT_INVALID'])
      expect(browse).not.toHaveBeenCalled()
      const ok = await call('places-search', { q: 'x' }, { token, run: 'run-sec-1' })
      expect(ok.status).toBe(200)
      expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'userA' } }))
    })

    it('a token for one user and run cannot be used as another run, when the run header is spelled differently', async () => {
      const token = mint({ userId: 'userA', runId: 'run-sec-2' })
      for (const run of ['RUN-SEC-2', 'run-sec-3', 'run-sec-2x']) {
        const r = await call('categories-list', {}, { token, run })
        expect([r.status, r.body.code]).toEqual([403, 'TOOL_NOT_ALLOWED'])
      }
    })

    it('a replayed tool token is by design valid inside its run and counted against the run ceiling', async () => {
      const run = 'run-sec-replay'
      const token = mint({ runId: run })
      for (let i = 0; i < 3; i++) expect((await call('categories-list', {}, { token, run })).status).toBe(200)
      // the same token cannot be turned into another run's quota
      expect((await call('categories-list', {}, { token, run: 'run-other' })).status).toBe(403)
    })

    it('there is no route that fetches a URL, runs SQL or a command', async () => {
      for (const path of ['fetch-url', 'http-get', 'sql', 'query', 'exec', 'shell', 'file-read', 'places-search/../sql']) {
        const token = mint({ runId: 'run-sec-4' })
        const res = await fetch(`${base}/internal/ai-tools/${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, 'x-ai-run-id': 'run-sec-4' },
          body: JSON.stringify({ url: 'http://169.254.169.254/latest/meta-data', sql: 'DROP TABLE "User"' }),
        })
        expect([404, 403]).toContain(res.status)
      }
    })

    it('SQL and URLs in q are plain text: passed once, as one string, to the same service as the public search', async () => {
      const q = "'; DROP TABLE \"User\"; -- http://evil.example/x"
      await call('places-search', { q })
      expect(browse).toHaveBeenCalledTimes(1)
      expect(browse.mock.calls[0][0]).toMatchObject({ q })
      // an id that looks like SQL is refused by the id pattern, before any read
      const bad = await call('place-details', { ids: ["x'; DROP TABLE \"Place\"; --"] })
      expect(bad.status).toBe(400)
      expect(findOne).not.toHaveBeenCalled()
    })

    it('a body of 2 MB is refused before any service call', async () => {
      const r = await call('places-search', JSON.stringify({ q: 'x', pad: 'p'.repeat(2_000_000) }))
      expect([400, 413]).toContain(r.status)
      expect(browse).not.toHaveBeenCalled()
    })
  })
})
