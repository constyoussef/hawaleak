import { createHmac } from 'node:crypto';
import { JwksVerifier, JwtVerifyError } from './jwks-verifier';
import { fakeJwks, makeKey, sign } from './test-tokens';

const NOW = Date.parse('2027-03-01T10:00:00Z');
const sec = Math.floor(NOW / 1000);
const ISS = 'https://issuer.test';
const AUD = 'app.test';
const expect_ = { issuers: [ISS], audiences: [AUD] };
const good = (over: Record<string, unknown> = {}) => ({ iss: ISS, aud: AUD, sub: 's1', iat: sec - 10, exp: sec + 600, ...over });

describe('JwksVerifier', () => {
  const keyA = makeKey('kid-a');
  const keyB = makeKey('kid-b');
  const evil = makeKey('kid-a'); // same kid, different key
  let now: number;
  const make = (fetch = fakeJwks(() => [keyA]), extra = {}) => ({
    fetch,
    v: new JwksVerifier({ jwksUrl: 'https://jwks.test', fetch, now: () => now, ...extra }),
  });
  const refused = (p: Promise<unknown>, reason?: string) =>
    p.then(
      () => {
        throw new Error('should have been refused');
      },
      (e) => {
        expect(e).toBeInstanceOf(JwtVerifyError);
        if (reason) expect(e.message).toBe(reason);
      },
    );

  beforeEach(() => {
    now = NOW;
  });

  it('accepts a valid token and returns its claims', async () => {
    const { v } = make();
    expect(await v.verify(sign(keyA, good()), expect_)).toMatchObject({ sub: 's1', iss: ISS });
  });

  it('accepts an audience list that contains ours, and any of several issuers', async () => {
    const { v } = make();
    await v.verify(sign(keyA, good({ aud: ['x', AUD] })), { issuers: ['other', ISS], audiences: [AUD] });
  });

  it('refuses a wrong issuer or audience', async () => {
    const { v } = make();
    await refused(v.verify(sign(keyA, good({ iss: 'https://evil.test' })), expect_), 'bad iss');
    await refused(v.verify(sign(keyA, good({ aud: 'someone.else' })), expect_), 'bad aud');
    await refused(v.verify(sign(keyA, good({ aud: undefined })), expect_), 'bad aud');
  });

  it('refuses alg none, HS256 (even signed with the public key) and anything but RS256', async () => {
    const { v } = make();
    const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const none = `${enc({ alg: 'none', kid: 'kid-a' })}.${enc(good())}.`;
    await refused(v.verify(none, expect_));
    const hsIn = `${enc({ alg: 'HS256', kid: 'kid-a' })}.${enc(good())}`;
    const hs = `${hsIn}.${createHmac('sha256', JSON.stringify(keyA.jwk)).update(hsIn).digest('base64url')}`;
    await refused(v.verify(hs, expect_), 'alg not allowed');
    await refused(v.verify(sign(keyA, good(), { alg: 'RS512' }), expect_), 'alg not allowed');
    await refused(v.verify(sign(keyA, good(), { alg: 'ES256' }), expect_), 'alg not allowed');
  });

  it('refuses a bad signature and a tampered payload', async () => {
    const { v } = make();
    await refused(v.verify(sign(evil, good()), expect_), 'bad signature');
    const [h, , s] = sign(keyA, good()).split('.');
    const forged = Buffer.from(JSON.stringify(good({ sub: 'admin' }))).toString('base64url');
    await refused(v.verify(`${h}.${forged}.${s}`, expect_), 'bad signature');
  });

  it('refuses garbage', async () => {
    const { v } = make();
    for (const t of ['', 'abc', 'a.b', 'a.b.c.d', 'a.b.', '!.@.#', 'x'.repeat(9000)]) await refused(v.verify(t, expect_));
  });

  it('checks expiry with a small clock skew', async () => {
    const { v } = make();
    await refused(v.verify(sign(keyA, good({ exp: sec - 120 })), expect_), 'expired');
    await v.verify(sign(keyA, good({ exp: sec - 30 })), expect_); // inside the 60 s skew
    await refused(v.verify(sign(keyA, good({ exp: undefined })), expect_), 'expired');
    await refused(v.verify(sign(keyA, good({ iat: sec + 300 })), expect_), 'issued in the future');
    await v.verify(sign(keyA, good({ iat: sec + 30 })), expect_);
    await refused(v.verify(sign(keyA, good({ nbf: sec + 300 })), expect_), 'not yet valid');
  });

  it('refuses a token without sub, or with no kid', async () => {
    const { v } = make();
    await refused(v.verify(sign(keyA, good({ sub: '' })), expect_), 'no sub');
    await refused(v.verify(sign(keyA, good(), { kid: undefined }), expect_), 'no kid');
  });

  it('caches keys by max-age, then fetches again', async () => {
    const { v, fetch } = make(fakeJwks(() => [keyA], { cacheControl: 'public, max-age=120' }));
    await v.verify(sign(keyA, good()), expect_);
    await v.verify(sign(keyA, good()), expect_);
    expect(fetch).toHaveBeenCalledTimes(1);
    now += 121_000;
    await v.verify(sign(keyA, good({ iat: sec + 100, exp: sec + 900 })), expect_);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('refetches once for an unknown kid (key rotation) and then accepts it', async () => {
    let keys = [keyA];
    const { v, fetch } = make(fakeJwks(() => keys));
    await v.verify(sign(keyA, good()), expect_);
    keys = [keyA, keyB];
    now += 11_000; // past the unknown-kid cooldown
    await v.verify(sign(keyB, good({ iat: sec + 5, exp: sec + 700 })), expect_);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('does not hammer the provider: a still-unknown kid refetches at most once per cooldown', async () => {
    const ghost = makeKey('ghost');
    const { v, fetch } = make();
    await v.verify(sign(keyA, good()), expect_);
    now += 11_000;
    await refused(v.verify(sign(ghost, good({ iat: sec + 5, exp: sec + 700 })), expect_), 'unknown kid');
    await refused(v.verify(sign(ghost, good({ iat: sec + 5, exp: sec + 700 })), expect_), 'unknown kid');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('shares one fetch between simultaneous tokens', async () => {
    const { v, fetch } = make();
    await Promise.all([v.verify(sign(keyA, good()), expect_), v.verify(sign(keyA, good()), expect_)]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('refuses when the key server fails, is unreachable or sends junk', async () => {
    await refused(make(fakeJwks(() => [keyA], { status: 500 })).v.verify(sign(keyA, good()), expect_), 'keys unavailable');
    const down = jest.fn().mockRejectedValue(new Error('boom'));
    await refused(make(down as never).v.verify(sign(keyA, good()), expect_), 'keys unreachable');
    const junk = jest.fn().mockResolvedValue(new Response('<html>', { status: 200 }));
    await refused(make(junk as never).v.verify(sign(keyA, good()), expect_), 'keys unreadable');
  });

  it('passes a timeout signal to the fetch', async () => {
    const { v, fetch } = make();
    await v.verify(sign(keyA, good()), expect_);
    expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it('ignores keys that are not RSA signing keys of at least 2048 bits', async () => {
    const small = { ...keyA, jwk: { ...keyA.jwk, n: 'AQAB', kid: 'kid-small' } };
    const enc = { ...keyA.jwk, kid: 'kid-enc', use: 'enc' };
    const fetch = jest.fn(async () => new Response(JSON.stringify({ keys: [small.jwk, enc, { kty: 'EC', kid: 'kid-ec' }] })));
    const { v } = make(fetch as never);
    await refused(v.verify(sign(keyA, good(), { kid: 'kid-enc' }), expect_), 'unknown kid');
  });
});
