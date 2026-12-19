import { createPublicKey, verify as cryptoVerify, type JsonWebKey, type KeyObject } from 'node:crypto';

/** Why a token was refused. Callers answer one generic error; this is for logs. */
export class JwtVerifyError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'JwtVerifyError';
  }
}

export type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}>;

export type JwksVerifierOptions = {
  jwksUrl: string;
  fetch?: FetchLike;
  /** Milliseconds since the epoch; injectable for tests. */
  now?: () => number;
  timeoutMs?: number;
  clockSkewSec?: number;
  /** Least time between two refetches caused by unknown key ids. */
  unknownKidCooldownMs?: number;
};

export type VerifyExpect = { issuers: readonly string[]; audiences: readonly string[] };
export type Claims = Record<string, unknown>;

const DEFAULT_TTL_SEC = 3600;
const MIN_TTL_SEC = 30;
const MAX_TTL_SEC = 86_400;
const MIN_MODULUS_BITS = 2048;

const b64json = (part: string): Record<string, unknown> => {
  try {
    const v: unknown = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    /* falls through */
  }
  throw new JwtVerifyError('malformed token');
};

/**
 * Checks RS256 ID tokens (Google, Apple) against a JWKS using only Node's
 * crypto. Keys are cached by `kid` for the response's `max-age`; an unknown
 * `kid` triggers one refetch (at most once per cooldown), so key rotation
 * works without letting a bad token make us hammer the provider.
 * Only RS256 is accepted: `none`, HS* and everything else is refused.
 */
export class JwksVerifier {
  private keys = new Map<string, KeyObject>();
  private expiresAt = 0;
  private lastFetchAt = 0;
  private inflight: Promise<void> | null = null;
  private readonly fetchFn: FetchLike;
  private readonly now: () => number;
  private readonly timeoutMs: number;
  private readonly skewSec: number;
  private readonly cooldownMs: number;
  private readonly url: string;

  constructor(opts: JwksVerifierOptions) {
    this.url = opts.jwksUrl;
    this.fetchFn = opts.fetch ?? (globalThis.fetch as unknown as FetchLike);
    this.now = opts.now ?? Date.now;
    this.timeoutMs = opts.timeoutMs ?? 5000;
    this.skewSec = opts.clockSkewSec ?? 60;
    this.cooldownMs = opts.unknownKidCooldownMs ?? 10_000;
  }

  async verify(token: string, expect: VerifyExpect): Promise<Claims> {
    if (typeof token !== 'string' || token.length > 8192) throw new JwtVerifyError('bad token');
    const parts = token.split('.');
    if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]*$/.test(p)) || !parts[2]) {
      throw new JwtVerifyError('malformed token');
    }
    const [h, p, s] = parts;
    const header = b64json(h);
    if (header.alg !== 'RS256') throw new JwtVerifyError('alg not allowed');
    if (typeof header.kid !== 'string' || !header.kid) throw new JwtVerifyError('no kid');

    const key = await this.keyFor(header.kid);
    const ok = cryptoVerify('RSA-SHA256', Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'));
    if (!ok) throw new JwtVerifyError('bad signature');

    const c = b64json(p);
    const nowSec = Math.floor(this.now() / 1000);
    if (typeof c.iss !== 'string' || !expect.issuers.includes(c.iss)) throw new JwtVerifyError('bad iss');
    const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
    if (!aud.some((a) => typeof a === 'string' && expect.audiences.includes(a))) throw new JwtVerifyError('bad aud');
    if (typeof c.exp !== 'number' || c.exp + this.skewSec <= nowSec) throw new JwtVerifyError('expired');
    if (typeof c.iat !== 'number' || c.iat - this.skewSec > nowSec) throw new JwtVerifyError('issued in the future');
    if (c.nbf !== undefined && (typeof c.nbf !== 'number' || c.nbf - this.skewSec > nowSec)) {
      throw new JwtVerifyError('not yet valid');
    }
    if (typeof c.sub !== 'string' || !c.sub) throw new JwtVerifyError('no sub');
    return c;
  }

  private async keyFor(kid: string): Promise<KeyObject> {
    const t = this.now();
    if (t >= this.expiresAt) await this.refresh();
    let key = this.keys.get(kid);
    if (!key && this.now() - this.lastFetchAt >= this.cooldownMs) {
      await this.refresh();
      key = this.keys.get(kid);
    }
    if (!key) throw new JwtVerifyError('unknown kid');
    return key;
  }

  /** One fetch at a time; callers arriving meanwhile share it. */
  private refresh(): Promise<void> {
    this.inflight ??= this.load().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  private async load(): Promise<void> {
    this.lastFetchAt = this.now();
    let res: Awaited<ReturnType<FetchLike>>;
    try {
      res = await this.fetchFn(this.url, { signal: AbortSignal.timeout(this.timeoutMs) });
    } catch {
      throw new JwtVerifyError('keys unreachable');
    }
    if (!res.ok) throw new JwtVerifyError('keys unavailable');
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new JwtVerifyError('keys unreadable');
    }
    const list = (body as { keys?: unknown })?.keys;
    if (!Array.isArray(list)) throw new JwtVerifyError('keys unreadable');
    const next = new Map<string, KeyObject>();
    for (const jwk of list as Array<JsonWebKey & { kid?: string; use?: string; alg?: string }>) {
      if (!jwk || jwk.kty !== 'RSA' || typeof jwk.kid !== 'string') continue;
      if ((jwk.use && jwk.use !== 'sig') || (jwk.alg && jwk.alg !== 'RS256')) continue;
      try {
        const k = createPublicKey({ key: jwk, format: 'jwk' });
        if ((k.asymmetricKeyDetails?.modulusLength ?? 0) >= MIN_MODULUS_BITS) next.set(jwk.kid, k);
      } catch {
        /* skip a key we cannot read */
      }
    }
    const maxAge = /max-age=(\d+)/i.exec(res.headers.get('cache-control') ?? '')?.[1];
    const ttl = Math.min(MAX_TTL_SEC, Math.max(MIN_TTL_SEC, maxAge ? Number(maxAge) : DEFAULT_TTL_SEC));
    this.keys = next;
    this.expiresAt = this.now() + ttl * 1000;
  }
}
