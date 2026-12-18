import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ConfigService } from '@nestjs/config';
import { NotFoundException } from '@nestjs/common';
import { generateKeyPairSync, verify } from 'node:crypto';
import { AppleRevoker } from './apple-revoker';
import { AppleSignInDto, GoogleSignInDto } from './oauth-auth.dto';
import { OAuthController } from './oauth.controller';
import { AuthAppleEnabledGuard, AuthGoogleEnabledGuard, authAppleEnabled, authGoogleEnabled, csv } from './oauth-flags';
import { oauthProviders, parseAppleTokenKey } from './oauth.providers';
import { open } from '../mfa/secret-box';

const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const p8 = ec.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const tokenKey = Buffer.alloc(32, 7);
const NOW = Date.parse('2027-03-01T10:00:00Z');

describe('flags', () => {
  const env = (v?: string) => ({ AUTH_GOOGLE: v, AUTH_APPLE: v }) as NodeJS.ProcessEnv;
  it('only "on" opens a route; unset, off and typos keep it closed', () => {
    expect([undefined, 'off', 'true', '1', ''].map((v) => authGoogleEnabled(env(v)) || authAppleEnabled(env(v)))).toEqual([false, false, false, false, false]);
    expect(authGoogleEnabled(env(' ON '))).toBe(true);
    expect(authAppleEnabled(env('on'))).toBe(true);
  });
  it('csv trims and drops empties', () => {
    expect(csv(' a, b ,,c')).toEqual(['a', 'b', 'c']);
    expect(csv(undefined)).toEqual([]);
  });
});

describe('POST /auth/google and /auth/apple', () => {
  const saved = { g: process.env.AUTH_GOOGLE, a: process.env.AUTH_APPLE };
  afterAll(() => {
    process.env.AUTH_GOOGLE = saved.g;
    process.env.AUTH_APPLE = saved.a;
  });

  it('answer 404 while their flag is off, each on its own', () => {
    delete process.env.AUTH_GOOGLE;
    process.env.AUTH_APPLE = 'off';
    expect(() => new AuthGoogleEnabledGuard().canActivate()).toThrow(NotFoundException);
    expect(() => new AuthAppleEnabledGuard().canActivate()).toThrow(NotFoundException);
    process.env.AUTH_GOOGLE = 'on';
    expect(new AuthGoogleEnabledGuard().canActivate()).toBe(true);
    expect(() => new AuthAppleEnabledGuard().canActivate()).toThrow(NotFoundException);
    process.env.AUTH_APPLE = 'on';
    expect(new AuthAppleEnabledGuard().canActivate()).toBe(true);
  });

  it('the flag guard is the first on each route, the throttler second', () => {
    const g = Reflect.getMetadata('__guards__', OAuthController.prototype.google);
    const a = Reflect.getMetadata('__guards__', OAuthController.prototype.apple);
    expect([g[0], g[1].name]).toEqual([AuthGoogleEnabledGuard, 'ThrottlerGuard']);
    expect([a[0], a[1].name]).toEqual([AuthAppleEnabledGuard, 'ThrottlerGuard']);
  });

  it('the controller hands the body to the service', async () => {
    const service = { signInGoogle: jest.fn().mockResolvedValue(1), signInApple: jest.fn().mockResolvedValue(2) };
    const c = new OAuthController(service as never);
    const client = { refresh: true, audience: 'app' } as never;
    await c.google({ idToken: 'T' }, client);
    await c.apple({ identityToken: 'I', nonce: 'N', fullName: { givenName: 'A' }, authorizationCode: 'C' }, client);
    expect(service.signInGoogle).toHaveBeenCalledWith('T', client);
    expect(service.signInApple).toHaveBeenCalledWith('I', 'N', { givenName: 'A' }, 'C', client);
  });

  it('the bodies are validated', async () => {
    const ok = 'x'.repeat(40);
    const bad = async (cls: object, plain: object) => (await validate(plainToInstance(cls as never, plain), { whitelist: true })).length > 0;
    expect(await bad(GoogleSignInDto, {})).toBe(true);
    expect(await bad(GoogleSignInDto, { idToken: 'short' })).toBe(true);
    expect(await bad(GoogleSignInDto, { idToken: ok })).toBe(false);
    expect(await bad(AppleSignInDto, { identityToken: ok })).toBe(true);
    expect(await bad(AppleSignInDto, { identityToken: ok, nonce: 'short' })).toBe(true);
    expect(await bad(AppleSignInDto, { identityToken: ok, nonce: 'n'.repeat(10), fullName: { givenName: 5 } })).toBe(true);
    expect(await bad(AppleSignInDto, { identityToken: ok, nonce: 'n'.repeat(10), fullName: { givenName: 'A', familyName: 'B' }, authorizationCode: 'c' })).toBe(false);
  });
});

describe('AppleRevoker', () => {
  const post = jest.fn();
  const make = () => new AppleRevoker({ teamId: 'TEAM123', keyId: 'KEY456', privateKey: p8, tokenKey, fetch: post as never, now: () => NOW });
  const ok = (body: unknown) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => body });
  beforeEach(() => post.mockReset());

  it('builds an ES256 client secret Apple can verify', () => {
    const jwt = make().clientSecret('com.hawaleak.app');
    const [h, p, s] = jwt.split('.');
    expect(JSON.parse(Buffer.from(h, 'base64url').toString())).toMatchObject({ alg: 'ES256', kid: 'KEY456' });
    expect(JSON.parse(Buffer.from(p, 'base64url').toString())).toEqual({
      iss: 'TEAM123',
      iat: NOW / 1000,
      exp: NOW / 1000 + 300,
      aud: 'https://appleid.apple.com',
      sub: 'com.hawaleak.app',
    });
    const pub = ec.publicKey;
    expect(verify('sha256', Buffer.from(`${h}.${p}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))).toBe(true);
  });

  it('accepts a .p8 with escaped newlines (as pasted into an env file)', () => {
    const r = new AppleRevoker({ teamId: 'T', keyId: 'K', privateKey: p8.replace(/\n/g, '\\n'), tokenKey, fetch: post as never });
    expect(r.clientSecret('c').split('.')).toHaveLength(3);
  });

  it('exchanges the code and seals the refresh token with its client id', async () => {
    post.mockResolvedValue(ok({ refresh_token: 'r-tok', access_token: 'a' }));
    const sealed = await make().exchangeCode('code-1', 'com.hawaleak.app');
    expect(sealed).toBeTruthy();
    expect(sealed).not.toContain('r-tok');
    expect(JSON.parse(open(tokenKey, sealed!))).toEqual({ c: 'com.hawaleak.app', t: 'r-tok' });
    const [url, init] = post.mock.calls[0];
    expect(url).toBe('https://appleid.apple.com/auth/token');
    const form = new URLSearchParams(init.body);
    expect(form.get('grant_type')).toBe('authorization_code');
    expect(form.get('code')).toBe('code-1');
    expect(form.get('client_id')).toBe('com.hawaleak.app');
    expect(form.get('client_secret')?.split('.')).toHaveLength(3);
  });

  it('exchange returns null (never throws) when Apple refuses or the network fails', async () => {
    post.mockResolvedValueOnce({ ok: false, status: 400, headers: { get: () => null }, json: async () => ({ error: 'invalid_grant' }) });
    expect(await make().exchangeCode('c', 'id')).toBeNull();
    post.mockRejectedValueOnce(new Error('offline'));
    expect(await make().exchangeCode('c', 'id')).toBeNull();
  });

  it('revokes the refresh token with the stored client id', async () => {
    post.mockResolvedValueOnce(ok({ refresh_token: 'r-tok' }));
    const r = make();
    const sealed = (await r.exchangeCode('c', 'com.hawaleak.business'))!;
    post.mockResolvedValueOnce({ ok: true, status: 200, headers: { get: () => null }, json: async () => { throw new Error('empty'); } });
    expect(await r.revoke(sealed)).toBe(true);
    const [url, init] = post.mock.calls[1];
    expect(url).toBe('https://appleid.apple.com/auth/revoke');
    const form = new URLSearchParams(init.body);
    expect(form.get('token')).toBe('r-tok');
    expect(form.get('token_type_hint')).toBe('refresh_token');
    expect(form.get('client_id')).toBe('com.hawaleak.business');
  });

  it('revoke returns false (never throws) on a refusal, a network error or junk', async () => {
    post.mockResolvedValueOnce(ok({ refresh_token: 'r' }));
    const r = make();
    const sealed = (await r.exchangeCode('c', 'id'))!;
    post.mockResolvedValueOnce({ ok: false, status: 400, headers: { get: () => null }, json: async () => ({}) });
    expect(await r.revoke(sealed)).toBe(false);
    post.mockRejectedValueOnce(new Error('offline'));
    expect(await r.revoke(sealed)).toBe(false);
    expect(await r.revoke('not-sealed')).toBe(false);
  });
});

describe('startup checks (flag on in production)', () => {
  const prev = { ...process.env };
  afterEach(() => {
    process.env = { ...prev };
  });
  const build = (token: unknown, cfg: Record<string, string>) => {
    const p = oauthProviders.find((x) => (x as { provide: unknown }).provide === token) as { useFactory: (c: ConfigService) => unknown };
    return p.useFactory({ get: (k: string) => cfg[k] } as never);
  };
  const names = { google: 'GOOGLE_VERIFIER', apple: 'APPLE_VERIFIER' };

  it('Google on in production without client ids refuses to start; with them it starts; off it never complains', () => {
    process.env.NODE_ENV = 'production';
    process.env.AUTH_GOOGLE = 'on';
    expect(() => build(names.google, {})).toThrow(/GOOGLE_CLIENT_IDS/);
    expect(() => build(names.google, { GOOGLE_CLIENT_IDS: 'a.test' })).not.toThrow();
    process.env.AUTH_GOOGLE = 'off';
    expect(() => build(names.google, {})).not.toThrow();
  });

  it('Apple on in production needs the bundle ids and the revocation settings', () => {
    process.env.NODE_ENV = 'production';
    process.env.AUTH_APPLE = 'on';
    expect(() => build(names.apple, {})).toThrow(/APPLE_BUNDLE_IDS/);
    expect(() => build(AppleRevoker, {})).toThrow(/APPLE_TEAM_ID/);
    const full = { APPLE_TEAM_ID: 'T', APPLE_KEY_ID: 'K', APPLE_PRIVATE_KEY: p8, APPLE_TOKEN_KEY: tokenKey.toString('hex') };
    expect(build(AppleRevoker, full)).toBeInstanceOf(AppleRevoker);
    process.env.AUTH_APPLE = 'off';
    expect(build(AppleRevoker, {})).toBeUndefined();
  });

  it('a bad APPLE_TOKEN_KEY is refused', () => {
    expect(() => parseAppleTokenKey('abcd')).toThrow(/32 bytes/);
    expect(parseAppleTokenKey(tokenKey.toString('base64'))?.length).toBe(32);
    expect(parseAppleTokenKey(undefined)).toBeNull();
  });
});
