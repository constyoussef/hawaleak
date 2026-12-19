import { createHash, randomUUID } from 'node:crypto'
import { JwtService } from '@nestjs/jwt'
import { PrismaPg } from '@prisma/adapter-pg'
import { IdentityProvider, PrismaClient, UserRole } from '@prisma/client'
import { Pool } from 'pg'
import type { PrismaService } from '../../../prisma.service'
import type { ClientContext } from '../client-context'
import { SessionsService } from '../sessions.service'
import { JwksVerifier } from './jwks-verifier'
import { OAuthAuthService } from './oauth-auth.service'
import { fakeJwks, makeKey, sign } from './test-tokens'

/**
 * Google and Apple sign-in (ADR-075, A3 and A4) against a REAL Postgres, with
 * test-signed tokens and a fake JWKS (no network). Runs only when
 * `TEST_DATABASE_URL` is set (a local throwaway database named "...test...").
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
const GOOGLE_AUD = 'google-web.test'
const APPLE_AUD = 'com.hawaleak.test'
const RELAY = '@privaterelay.appleid.com'

suite('Google and Apple sign-in on a real Postgres', () => {
  jest.setTimeout(60_000)
  const key = makeKey('k1')
  const run = randomUUID().slice(0, 8)
  const mail = (n: string) => `${n}-${run}@example.com`.toLowerCase()
  const sha = (s: string) => createHash('sha256').update(s).digest('hex')
  const sec = () => Math.floor(Date.now() / 1000)
  let prisma: PrismaClient
  let svc: OAuthAuthService
  let sub = 0
  const newSub = () => `sub-${run}-${++sub}`
  const revoker = { exchangeCode: jest.fn(), revoke: jest.fn() }

  const gTok = (over: Record<string, unknown> = {}) =>
    sign(key, {
      iss: 'https://accounts.google.com',
      aud: GOOGLE_AUD,
      sub: newSub(),
      email: mail(`g${newSub()}`),
      email_verified: true,
      name: 'Gina Google',
      iat: sec(),
      exp: sec() + 600,
      ...over,
    })
  const aTok = (nonce: string, over: Record<string, unknown> = {}) =>
    sign(key, {
      iss: 'https://appleid.apple.com',
      aud: APPLE_AUD,
      sub: newSub(),
      email: mail(`a${newSub()}`),
      email_verified: 'true',
      nonce: sha(nonce),
      iat: sec(),
      exp: sec() + 600,
      ...over,
    })
  const fail = (p: Promise<unknown>) =>
    p.then(
      () => null,
      (e) => ({ status: e.status as number, code: e.response?.code as string | undefined }),
    )
  const idOf = (p: IdentityProvider, s: string) =>
    prisma.userIdentity.findUnique({ where: { provider_providerUserId: { provider: p, providerUserId: s } } })

  beforeAll(async () => {
    prisma = new PrismaClient({ adapter: new PrismaPg(new Pool({ connectionString: assertSafe(TEST_URL), max: 4 })) })
    const db = prisma as unknown as PrismaService
    const config = { get: (_k: string, d?: unknown) => d, getOrThrow: () => 'test-secret' }
    const sessions = new SessionsService(db, new JwtService({ secret: 'test-secret' }), config as never)
    const mk = () => new JwksVerifier({ jwksUrl: 'https://jwks.test', fetch: fakeJwks(() => [key]) })
    svc = new OAuthAuthService(
      db,
      sessions,
      mk(),
      mk(),
      { GOOGLE_CLIENT_IDS: `other.test, ${GOOGLE_AUD}`, APPLE_BUNDLE_IDS: APPLE_AUD } as never,
      revoker as never,
    )
  })

  afterAll(async () => {
    const emails = { contains: `-${run}@`, mode: 'insensitive' as const }
    const users = await prisma.user.findMany({
      where: { OR: [{ email: emails }, { identities: { some: { providerUserId: { startsWith: `sub-${run}` } } } }] },
      select: { id: true },
    })
    const ids = users.map((u) => u.id)
    await prisma.session.deleteMany({ where: { userId: { in: ids } } })
    await prisma.auditEvent.deleteMany({ where: { actorId: { in: ids } } })
    await prisma.userIdentity.deleteMany({ where: { userId: { in: ids } } })
    await prisma.user.deleteMany({ where: { id: { in: ids } } })
    await prisma.$disconnect()
  })

  beforeEach(() => {
    revoker.exchangeCode.mockReset()
    revoker.revoke.mockReset()
  })

  describe('Google', () => {
    it('creates a USER with tokens, isNew, a google identity and the name', async () => {
      const s = newSub()
      const res = await svc.signInGoogle(gTok({ sub: s, email: mail('new') }), APP)
      expect(res.data.isNew).toBe(true)
      expect(res.data.accessToken).toBeTruthy()
      expect(res.data.user).toMatchObject({ role: 'USER', email: mail('new') })
      const u = await prisma.user.findUnique({ where: { id: res.data.user.id } })
      expect(u).toMatchObject({ name: 'Gina Google', password: null })
      expect(u?.emailVerifiedAt).toBeTruthy()
      expect(await idOf('google', s)).toMatchObject({ userId: u!.id, emailVerified: true })
    })

    it('signs the same person in again (isNew false), by sub, even if the email changed', async () => {
      const s = newSub()
      const a = await svc.signInGoogle(gTok({ sub: s, email: mail('same') }), APP)
      const b = await svc.signInGoogle(gTok({ sub: s, email: mail('other-address') }), APP)
      expect(b.data.isNew).toBe(false)
      expect(b.data.user.id).toBe(a.data.user.id)
    })

    it('links to an existing user with that verified email and marks it verified', async () => {
      const u = await prisma.user.create({ data: { email: mail('link'), role: UserRole.USER } })
      const s = newSub()
      const res = await svc.signInGoogle(gTok({ sub: s, email: mail('LINK') }), APP)
      expect(res.data).toMatchObject({ isNew: false, user: { id: u.id } })
      expect(await idOf('google', s)).toMatchObject({ userId: u.id })
      expect((await prisma.user.findUnique({ where: { id: u.id } }))?.emailVerifiedAt).toBeTruthy()
    })

    it('refuses email_verified false (and missing), creating nothing', async () => {
      const e = mail('unver')
      expect(await fail(svc.signInGoogle(gTok({ email: e, email_verified: false }), APP))).toEqual({ status: 401, code: 'INVALID_TOKEN' })
      expect(await fail(svc.signInGoogle(gTok({ email: e, email_verified: undefined }), APP))).toMatchObject({ status: 401 })
      expect(await prisma.user.count({ where: { email: e } })).toBe(0)
    })

    it('accepts the string "true" Google sometimes sends', async () => {
      await svc.signInGoogle(gTok({ email_verified: 'true' }), APP)
    })

    it('refuses a wrong audience, issuer, signature, and an expired token', async () => {
      const other = makeKey('k1')
      for (const t of [
        gTok({ aud: 'not-ours.test' }),
        gTok({ iss: 'https://evil.test' }),
        gTok({ exp: sec() - 600 }),
        sign(other, { iss: 'accounts.google.com', aud: GOOGLE_AUD, sub: 'x', email: mail('x'), email_verified: true, iat: sec(), exp: sec() + 60 }),
      ]) {
        expect(await fail(svc.signInGoogle(t, APP))).toEqual({ status: 401, code: 'INVALID_TOKEN' })
      }
      await svc.signInGoogle(gTok({ iss: 'accounts.google.com' }), APP) // the bare form is fine too
    })

    it('accepts any of the configured client ids', async () => {
      await svc.signInGoogle(gTok({ aud: 'other.test' }), APP)
    })

    it('refuses staff and admin accounts, with the same answer, and links nothing', async () => {
      for (const role of [UserRole.ADMIN, UserRole.DATA_ENTRY]) {
        const e = mail(`staff-${role}`)
        const u = await prisma.user.create({ data: { email: e, role, password: 'x' } })
        const s = newSub()
        expect(await fail(svc.signInGoogle(gTok({ sub: s, email: e }), APP))).toEqual({ status: 401, code: 'INVALID_TOKEN' })
        expect(await idOf('google', s)).toBeNull()
        expect(await prisma.session.count({ where: { userId: u.id } })).toBe(0)
      }
    })

    it('refuses a deleted account whose identity is still linked', async () => {
      const s = newSub()
      const a = await svc.signInGoogle(gTok({ sub: s }), APP)
      await prisma.user.update({ where: { id: a.data.user.id }, data: { deletedAt: new Date() } })
      expect(await fail(svc.signInGoogle(gTok({ sub: s }), APP))).toEqual({ status: 401, code: 'INVALID_TOKEN' })
    })

    it('after deletion (identity and email gone) the same Google account can start fresh', async () => {
      const s = newSub()
      const a = await svc.signInGoogle(gTok({ sub: s, email: mail('again') }), APP)
      await prisma.userIdentity.deleteMany({ where: { userId: a.data.user.id } })
      await prisma.user.update({ where: { id: a.data.user.id }, data: { deletedAt: new Date(), email: null } })
      const b = await svc.signInGoogle(gTok({ sub: s, email: mail('again') }), APP)
      expect(b.data.isNew).toBe(true)
      expect(b.data.user.id).not.toBe(a.data.user.id)
    })

    it('keeps an existing name and does not overwrite it', async () => {
      const u = await prisma.user.create({ data: { email: mail('named'), name: 'Kept Name' } })
      await svc.signInGoogle(gTok({ email: mail('named'), name: 'Google Name' }), APP)
      expect((await prisma.user.findUnique({ where: { id: u.id } }))?.name).toBe('Kept Name')
    })

    it('a Business-app request gets a business session; anything else is the app', async () => {
      const res = await svc.signInGoogle(gTok(), { refresh: true, audience: 'business' })
      expect(res.data.accessToken).toBeTruthy()
      const sess = await prisma.session.findFirst({ where: { userId: res.data.user.id } })
      expect(sess?.audience).toBe('business')
    })

    it('two first sign-ins racing on the same Google account end up with one user', async () => {
      const s = newSub()
      const e = mail('race')
      const [a, b] = await Promise.all([svc.signInGoogle(gTok({ sub: s, email: e }), APP), svc.signInGoogle(gTok({ sub: s, email: e }), APP)])
      expect(a.data.user.id).toBe(b.data.user.id)
      expect(await prisma.user.count({ where: { email: e } })).toBe(1)
    })
  })

  describe('Apple', () => {
    const call = (nonce: string, tok: string, extra: { name?: { givenName?: string; familyName?: string }; code?: string } = {}) =>
      svc.signInApple(tok, nonce, extra.name, extra.code, APP)

    it('creates a USER when the nonce hash matches', async () => {
      const n = `raw-nonce-${run}-1`
      const s = newSub()
      const res = await call(n, aTok(n, { sub: s, email: mail('apple-new') }))
      expect(res.data).toMatchObject({ isNew: true, user: { role: 'USER', email: mail('apple-new') } })
      expect(await idOf('apple', s)).toMatchObject({ emailVerified: true })
    })

    it('refuses a nonce mismatch or a missing nonce claim', async () => {
      expect(await fail(call('raw-nonce-aaaa', aTok('raw-nonce-bbbb')))).toEqual({ status: 401, code: 'INVALID_TOKEN' })
      expect(await fail(call('raw-nonce-aaaa', aTok('x', { nonce: undefined })))).toMatchObject({ status: 401 })
      // the raw nonce itself (not its hash) in the token is not accepted
      expect(await fail(call('raw-nonce-aaaa', aTok('x', { nonce: 'raw-nonce-aaaa' })))).toMatchObject({ status: 401 })
    })

    it('refuses a wrong audience or issuer', async () => {
      const n = 'raw-nonce-cccc'
      expect(await fail(call(n, aTok(n, { aud: 'com.someone.else' })))).toMatchObject({ status: 401 })
      expect(await fail(call(n, aTok(n, { iss: 'https://accounts.google.com' })))).toMatchObject({ status: 401 })
    })

    it('saves the name only when the account is new or has none', async () => {
      const n = 'raw-nonce-dddd'
      const s = newSub()
      const first = await call(n, aTok(n, { sub: s, email: mail('nm') }), { name: { givenName: 'Ali', familyName: 'Hassan' } })
      expect((await prisma.user.findUnique({ where: { id: first.data.user.id } }))?.name).toBe('Ali Hassan')
      await call(n, aTok(n, { sub: s }), { name: { givenName: 'Someone', familyName: 'Else' } })
      expect((await prisma.user.findUnique({ where: { id: first.data.user.id } }))?.name).toBe('Ali Hassan')
      // an account with no name gets it on a later sign-in
      const u = await prisma.user.create({ data: { email: mail('noname') } })
      await call(n, aTok(n, { email: mail('noname') }), { name: { givenName: 'Late' } })
      expect((await prisma.user.findUnique({ where: { id: u.id } }))?.name).toBe('Late')
    })

    it('links a real verified email to the existing user', async () => {
      const u = await prisma.user.create({ data: { email: mail('alink') } })
      const n = 'raw-nonce-eeee'
      const res = await call(n, aTok(n, { email: mail('alink') }))
      expect(res.data).toMatchObject({ isNew: false, user: { id: u.id } })
    })

    it('never links a hidden (private relay) address to an existing account', async () => {
      const relay = `${run}abc${RELAY}`
      const u = await prisma.user.create({ data: { email: relay } })
      const n = 'raw-nonce-ffff'
      const s = newSub()
      const res = await call(n, aTok(n, { sub: s, email: relay, is_private_email: 'true' }))
      expect(res.data.isNew).toBe(true)
      expect(res.data.user.id).not.toBe(u.id)
      // the address is taken, so the new account does not hold it
      expect((await prisma.user.findUnique({ where: { id: res.data.user.id } }))?.email).toBeNull()
      // the next sign-in finds it by the linked apple sub
      const again = await call(n, aTok(n, { sub: s, email: relay, is_private_email: 'true' }))
      expect(again.data).toMatchObject({ isNew: false, user: { id: res.data.user.id } })
    })

    it('a hidden address is also detected by the is_private_email claim alone', async () => {
      const u = await prisma.user.create({ data: { email: mail('priv') } })
      const n = 'raw-nonce-gggg'
      const res = await call(n, aTok(n, { email: mail('priv'), is_private_email: true }))
      expect(res.data.user.id).not.toBe(u.id)
    })

    it('an unverified Apple email does not link and is not stored', async () => {
      const u = await prisma.user.create({ data: { email: mail('aunver') } })
      const n = 'raw-nonce-hhhh'
      const res = await call(n, aTok(n, { email: mail('aunver'), email_verified: 'false' }))
      expect(res.data.user.id).not.toBe(u.id)
    })

    it('refuses staff and deleted accounts', async () => {
      const n = 'raw-nonce-iiii'
      const e = mail('astaff')
      await prisma.user.create({ data: { email: e, role: UserRole.ADMIN, password: 'x' } })
      expect(await fail(call(n, aTok(n, { email: e })))).toEqual({ status: 401, code: 'INVALID_TOKEN' })
      const s = newSub()
      const a = await call(n, aTok(n, { sub: s }))
      await prisma.user.update({ where: { id: a.data.user.id }, data: { deletedAt: new Date() } })
      expect(await fail(call(n, aTok(n, { sub: s })))).toMatchObject({ status: 401 })
    })

    it('swaps the authorizationCode and stores the sealed token; a failed swap does not block sign-in', async () => {
      const n = 'raw-nonce-jjjj'
      const s = newSub()
      revoker.exchangeCode.mockResolvedValueOnce('sealed-token')
      const res = await call(n, aTok(n, { sub: s }), { code: 'code-1' })
      expect(revoker.exchangeCode).toHaveBeenCalledWith('code-1', APPLE_AUD)
      expect((await idOf('apple', s))?.appleTokenSealed).toBe('sealed-token')
      revoker.exchangeCode.mockResolvedValueOnce(null)
      expect((await call(n, aTok(n, { sub: s }), { code: 'code-2' })).data.user.id).toBe(res.data.user.id)
      expect((await idOf('apple', s))?.appleTokenSealed).toBe('sealed-token')
    })
  })
})
