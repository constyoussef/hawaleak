import { ForbiddenException, Logger } from '@nestjs/common'
import { validate } from 'class-validator'
import { plainToInstance } from 'class-transformer'
import { chunk, EXPO_BATCH, HttpExpoPushClient } from './expo-push.client'
import { RegisterPushTokenDto, RemovePushTokenDto } from './dto/push-token.dto'
import { afterCommit, appOfAudience, PushService, TICKET_KEEP_MS } from './push.service'
import { PUSH_TEMPLATES, type PushTemplateId, renderPush } from './push.templates'
import { FakeExpo, fakePushDb } from './testing/fake-push'

const TOKEN = 'ExponentPushToken[abcdefghijklmnop]'
const TOKEN2 = 'ExponentPushToken[qrstuvwxyz012345]'
const auth = (sub: string, aud = 'delivery', sid: string | undefined = 's1') => ({ sub, role: 'USER', aud, sid }) as never

function setup(on = true) {
  process.env.PUSH = on ? 'on' : 'off'
  const f = fakePushDb()
  const expo = new FakeExpo()
  const svc = new PushService(f.db as never, expo)
  return { ...f, expo, svc }
}
afterEach(() => {
  delete process.env.PUSH
  jest.restoreAllMocks()
})

describe('token validation', () => {
  const check = async (body: object, cls: new () => object = RegisterPushTokenDto) => validate(plainToInstance(cls, body))
  it('accepts an Expo token', async () => {
    expect(await check({ token: TOKEN, platform: 'ios', locale: 'ar-EG' })).toEqual([])
    expect(await check({ token: 'ExpoPushToken[abcdefghijkl]', platform: 'android', locale: 'en' })).toEqual([])
  })
  it.each(['', 'abc', 'ExponentPushToken[]', 'ExponentPushToken[a b c d e f g h]', 'FcmToken[abcdefghijklmnop]', `ExponentPushToken[${'a'.repeat(300)}]`])('refuses %p', async (token) => {
    expect((await check({ token, platform: 'ios', locale: 'ar' })).length).toBeGreaterThan(0)
    expect((await check({ token }, RemovePushTokenDto)).length).toBeGreaterThan(0)
  })
  it('refuses another platform or a bad locale', async () => {
    expect((await check({ token: TOKEN, platform: 'web', locale: 'ar' })).length).toBeGreaterThan(0)
    expect((await check({ token: TOKEN, platform: 'ios', locale: 'x'.repeat(40) })).length).toBeGreaterThan(0)
  })
})

describe('app from the audience', () => {
  it.each([
    ['app', 'consumer'],
    [undefined, 'consumer'],
    ['business', 'business'],
    ['delivery', 'delivery'],
    [['delivery'], 'delivery'],
  ])('%p is %p', (aud, app) => expect(appOfAudience(aud as never)).toBe(app))
  it('refuses the admin web', () => {
    expect(() => appOfAudience('admin')).toThrow(ForbiddenException)
  })
})

describe('register and remove', () => {
  it('stores the token with app, session and a normalised locale', async () => {
    const { svc, tokens } = setup()
    await svc.register(auth('u1', 'business'), { token: TOKEN, platform: 'ios', locale: 'EN-us' })
    expect(tokens).toHaveLength(1)
    expect(tokens[0]).toMatchObject({ userId: 'u1', app: 'business', sessionId: 's1', platform: 'ios', locale: 'en', token: TOKEN })
  })
  it('registers an unknown language as Arabic', async () => {
    const { svc, tokens } = setup()
    await svc.register(auth('u1'), { token: TOKEN, platform: 'android', locale: 'fr' })
    expect(tokens[0].locale).toBe('ar')
  })
  it('upsert: the same token again is one row, refreshed and re-enabled', async () => {
    const { svc, tokens } = setup()
    await svc.register(auth('u1'), { token: TOKEN, platform: 'ios', locale: 'ar' })
    tokens[0].disabledAt = new Date()
    await svc.register(auth('u1'), { token: TOKEN, platform: 'ios', locale: 'en' })
    expect(tokens).toHaveLength(1)
    expect(tokens[0]).toMatchObject({ locale: 'en', disabledAt: null })
  })
  it('reassign: a token seen under another account moves to it', async () => {
    const { svc, tokens } = setup()
    await svc.register(auth('u1', 'delivery', 's1'), { token: TOKEN, platform: 'ios', locale: 'ar' })
    await svc.register(auth('u2', 'app', 's9'), { token: TOKEN, platform: 'ios', locale: 'ar' })
    expect(tokens).toHaveLength(1)
    expect(tokens[0]).toMatchObject({ userId: 'u2', sessionId: 's9', app: 'consumer' })
  })
  it('registers even while PUSH is off', async () => {
    const { svc, tokens } = setup(false)
    await svc.register(auth('u1'), { token: TOKEN, platform: 'ios', locale: 'ar' })
    expect(tokens).toHaveLength(1)
  })
  it('remove deletes only the caller\'s own token', async () => {
    const { svc, tokens } = setup()
    await svc.register(auth('u1'), { token: TOKEN, platform: 'ios', locale: 'ar' })
    await svc.remove(auth('u2'), TOKEN)
    expect(tokens).toHaveLength(1)
    await svc.remove(auth('u1'), TOKEN)
    expect(tokens).toHaveLength(0)
    await expect(svc.remove(auth('u1'), TOKEN)).resolves.toBeUndefined()
  })
})

describe('templates', () => {
  const ids = Object.keys(PUSH_TEMPLATES) as PushTemplateId[]
  it('every template has Arabic and English, short, and no personal data', () => {
    for (const id of ids) {
      for (const lang of ['ar', 'en'] as const) {
        const t = PUSH_TEMPLATES[id][lang]
        expect(t.title.length).toBeGreaterThan(0)
        expect(t.title.length).toBeLessThanOrEqual(40)
        expect(t.body.length).toBeGreaterThan(0)
        expect(t.body.length).toBeLessThanOrEqual(80)
        // no digits (amounts, phones, addresses), no "@", no placeholders
        expect(`${t.title} ${t.body}`).not.toMatch(/[0-9٠-٩@{}$]/)
      }
    }
  })
  it('params go to the data payload, never into the text', () => {
    const r = renderPush({ id: 'delivery.offer.new', params: { requestId: 'req_secret_1', offerId: 'off_2' } }, 'en')
    expect(r.data).toEqual({ type: 'delivery.offer.new', requestId: 'req_secret_1', offerId: 'off_2' })
    expect(`${r.title} ${r.body}`).not.toMatch(/req_secret_1|off_2/)
  })
  it('picks the language by locale, Arabic by default', () => {
    expect(renderPush({ id: 'delivery.offer.new' }, 'en').title).toBe(PUSH_TEMPLATES['delivery.offer.new'].en.title)
    expect(renderPush({ id: 'delivery.offer.new' }, 'ar').title).toBe(PUSH_TEMPLATES['delivery.offer.new'].ar.title)
    expect(renderPush({ id: 'delivery.offer.new' }, 'zz').title).toBe(PUSH_TEMPLATES['delivery.offer.new'].ar.title)
  })
})

describe('sendToUser', () => {
  const addTokens = async (svc: PushService) => {
    await svc.register(auth('u1'), { token: TOKEN, platform: 'ios', locale: 'en' })
    await svc.register(auth('u1'), { token: TOKEN2, platform: 'android', locale: 'ar' })
  }
  it('sends each device the text in its own language and stores the tickets', async () => {
    const { svc, expo, tickets } = setup()
    await addTokens(svc)
    await svc.sendToUser('u1', 'delivery', { id: 'delivery.offer.new', params: { requestId: 'r1' } })
    expect(expo.all.map((m) => [m.to, m.title])).toEqual([
      [TOKEN, PUSH_TEMPLATES['delivery.offer.new'].en.title],
      [TOKEN2, PUSH_TEMPLATES['delivery.offer.new'].ar.title],
    ])
    expect(tickets).toHaveLength(2)
  })
  it('sends to the user\'s tokens of that app only', async () => {
    const { svc, expo } = setup()
    await addTokens(svc)
    await svc.sendToUser('u1', 'business', { id: 'delivery.offer.new' })
    await svc.sendToUser('u2', 'delivery', { id: 'delivery.offer.new' })
    expect(expo.sent).toHaveLength(0)
  })
  it('flag off: nothing is sent, not even a lookup', async () => {
    const { svc, expo } = setup(false)
    await addTokens(svc)
    await svc.sendToUser('u1', 'delivery', { id: 'delivery.offer.new' })
    expect(expo.sent).toHaveLength(0)
    delete process.env.PUSH
    await svc.sendToUser('u1', 'delivery', { id: 'delivery.offer.new' })
    expect(expo.sent).toHaveLength(0)
  })
  it('a DeviceNotRegistered ticket disables that token and keeps no ticket for it', async () => {
    const { svc, expo, tokens, tickets } = setup()
    await addTokens(svc)
    expo.nextTickets = (m) => (m.to === TOKEN ? { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: 'ok1' })
    await svc.sendToUser('u1', 'delivery', { id: 'delivery.offer.new' })
    expect(tokens.find((t) => t.token === TOKEN)!.disabledAt).toBeInstanceOf(Date)
    expect(tokens.find((t) => t.token === TOKEN2)!.disabledAt).toBeNull()
    expect(tickets).toHaveLength(1)
    // the next send skips the disabled device
    expo.sent.length = 0
    await svc.sendToUser('u1', 'delivery', { id: 'delivery.offer.new' })
    expect(expo.all.map((m) => m.to)).toEqual([TOKEN2])
  })
  it('never throws when Expo is down', async () => {
    const { svc, expo } = setup()
    await addTokens(svc)
    expo.failSend = true
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
    await expect(svc.sendToUser('u1', 'delivery', { id: 'delivery.offer.new' })).resolves.toBeUndefined()
  })
  it('sendToRiders looks the rider profile up and sends to that user', async () => {
    const { svc, expo, riders } = setup()
    riders.push({ id: 'rider1', userId: 'u1' })
    await addTokens(svc)
    await svc.sendToRiders(['rider1', 'rider1'], { id: 'delivery.offer.cancelled' })
    expect(expo.sent).toHaveLength(1)
    expect(expo.all).toHaveLength(2)
  })
})

describe('receipts', () => {
  const sendOne = async (f: ReturnType<typeof setup>) => {
    await f.svc.register(auth('u1'), { token: TOKEN, platform: 'ios', locale: 'ar' })
    await f.svc.sendToUser('u1', 'delivery', { id: 'delivery.offer.new' })
  }
  it('an ok receipt just deletes its ticket', async () => {
    const f = setup()
    await sendOne(f)
    f.expo.receipts = { t1: { status: 'ok' } }
    expect(await f.svc.processReceipts()).toBe(1)
    expect(f.tickets).toHaveLength(0)
    expect(f.tokens[0].disabledAt).toBeNull()
  })
  it('DeviceNotRegistered in a receipt disables the token', async () => {
    const f = setup()
    await sendOne(f)
    f.expo.receipts = { t1: { status: 'error', details: { error: 'DeviceNotRegistered' } } }
    await f.svc.processReceipts()
    expect(f.tokens[0].disabledAt).toBeInstanceOf(Date)
    expect(f.tickets).toHaveLength(0)
  })
  it('another receipt error is logged, the token stays enabled', async () => {
    const f = setup()
    await sendOne(f)
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    f.expo.receipts = { t1: { status: 'error', details: { error: 'MessageRateExceeded' } } }
    await f.svc.processReceipts()
    expect(f.tokens[0].disabledAt).toBeNull()
    expect(f.tickets).toHaveLength(0)
  })
  it('a receipt Expo does not have yet keeps its ticket for the next run', async () => {
    const f = setup()
    await sendOne(f)
    expect(await f.svc.processReceipts()).toBe(0)
    expect(f.tickets).toHaveLength(1)
  })
  it('deletes tickets older than 24 hours without asking Expo', async () => {
    const f = setup()
    await sendOne(f)
    f.tickets[0].createdAt = new Date(Date.now() - TICKET_KEEP_MS - 60_000)
    expect(await f.svc.processReceipts()).toBe(1)
    expect(f.tickets).toHaveLength(0)
    expect(f.expo.receiptCalls).toHaveLength(0)
  })
})

describe('HttpExpoPushClient', () => {
  const okFetch = () =>
    jest.fn(async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body)
      const data = Array.isArray(body) ? body.map((_: unknown, i: number) => ({ status: 'ok', id: `id${i}` })) : Object.fromEntries(body.ids.map((id: string) => [id, { status: 'ok' }]))
      return { ok: true, status: 200, json: async () => ({ data }) } as Response
    })
  const msg = (n: number) => Array.from({ length: n }, (_, i) => ({ to: `ExponentPushToken[${i}]`, title: 't', body: 'b' }))

  it('sends in batches of at most 100 and returns tickets in order', async () => {
    const fetchFn = okFetch()
    const client = new HttpExpoPushClient(undefined, fetchFn as never)
    const tickets = await client.send(msg(250))
    expect(fetchFn.mock.calls.map((c) => JSON.parse(c[1].body).length)).toEqual([100, 100, 50])
    expect(tickets).toHaveLength(250)
    expect(fetchFn.mock.calls[0][0]).toBe('https://exp.host/--/api/v2/push/send')
    expect(EXPO_BATCH).toBe(100)
  })
  it('reads receipts in batches from getReceipts', async () => {
    const fetchFn = okFetch()
    const client = new HttpExpoPushClient(undefined, fetchFn as never)
    const ids = Array.from({ length: 130 }, (_, i) => `t${i}`)
    const out = await client.getReceipts(ids)
    expect(Object.keys(out)).toHaveLength(130)
    expect(fetchFn.mock.calls.map((c) => c[0])).toEqual(Array(2).fill('https://exp.host/--/api/v2/push/getReceipts'))
  })
  it('adds the bearer token only when EXPO_ACCESS_TOKEN is set', async () => {
    const a = okFetch()
    await new HttpExpoPushClient('secret', a as never).send(msg(1))
    expect((a.mock.calls[0][1] as unknown as { headers: Record<string, string> }).headers.Authorization).toBe('Bearer secret')
    const b = okFetch()
    await new HttpExpoPushClient(undefined, b as never).send(msg(1))
    expect((b.mock.calls[0][1] as unknown as { headers: Record<string, string> }).headers.Authorization).toBeUndefined()
  })
  it('throws on an HTTP error or a ticket list of the wrong size', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const bad = jest.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }) as Response)
    await expect(new HttpExpoPushClient(undefined, bad as never).send(msg(1))).rejects.toThrow('503')
    const short = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: [] }) }) as Response)
    await expect(new HttpExpoPushClient(undefined, short as never).send(msg(2))).rejects.toThrow()
  })
  it('chunk splits evenly', () => expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]))
})

describe('afterCommit', () => {
  it('swallows a rejected and a thrown push', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const log = new Logger('t')
    expect(() => afterCommit(log, () => Promise.reject(new Error('x')))).not.toThrow()
    expect(() =>
      afterCommit(log, () => {
        throw new Error('y')
      }),
    ).not.toThrow()
    await new Promise((r) => setImmediate(r))
    expect(warn).toHaveBeenCalledTimes(2)
  })
})
