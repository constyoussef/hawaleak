import { Logger } from '@nestjs/common';
import { createPrivateKey, sign } from 'node:crypto';
import type { FetchLike } from './jwks-verifier';
import { open, seal } from '../mfa/secret-box';

const APPLE = 'https://appleid.apple.com';

type PostInit = { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal };
export type PostFetch = (url: string, init: PostInit) => ReturnType<FetchLike>;

export type AppleRevokerConfig = {
  teamId: string;
  keyId: string;
  /** The .p8 contents (PKCS#8 PEM). `\n` written as two characters is accepted. */
  privateKey: string;
  /** 32-byte key for sealing the stored Apple token. */
  tokenKey: Buffer;
  fetch?: PostFetch;
  now?: () => number;
};

/**
 * Sign in with Apple, server side: swaps the app's `authorizationCode` for a
 * refresh token (kept sealed, AES-256-GCM under `APPLE_TOKEN_KEY`) and, when
 * the account is deleted, revokes it at Apple (App Store rule 5.1.1(v)).
 * Nothing here ever throws to the caller: failures are logged.
 */
export class AppleRevoker {
  private readonly log = new Logger(AppleRevoker.name);
  private readonly post: PostFetch;
  private readonly now: () => number;

  constructor(private readonly cfg: AppleRevokerConfig) {
    this.post = (cfg.fetch ?? (globalThis.fetch as unknown)) as PostFetch;
    this.now = cfg.now ?? Date.now;
  }

  /** The ES256 JWT Apple wants as `client_secret`, valid five minutes. */
  clientSecret(clientId: string): string {
    const iat = Math.floor(this.now() / 1000);
    const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const input = `${enc({ alg: 'ES256', kid: this.cfg.keyId, typ: 'JWT' })}.${enc({
      iss: this.cfg.teamId,
      iat,
      exp: iat + 300,
      aud: APPLE,
      sub: clientId,
    })}`;
    const key = createPrivateKey(this.cfg.privateKey.replace(/\\n/g, '\n'));
    const sig = sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
    return `${input}.${sig.toString('base64url')}`;
  }

  private async form(path: string, params: Record<string, string>): Promise<{ ok: boolean; body: unknown }> {
    const res = await this.post(`${APPLE}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
      signal: AbortSignal.timeout(8000),
    });
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      /* revoke answers an empty body */
    }
    return { ok: res.ok, body };
  }

  /**
   * Exchange the sign-in `authorizationCode`; returns the sealed refresh
   * token (with its client id), or null when Apple said no.
   */
  async exchangeCode(code: string, clientId: string): Promise<string | null> {
    try {
      const r = await this.form('/auth/token', {
        client_id: clientId,
        client_secret: this.clientSecret(clientId),
        code,
        grant_type: 'authorization_code',
      });
      const token = (r.body as { refresh_token?: unknown } | null)?.refresh_token;
      if (!r.ok || typeof token !== 'string' || !token) {
        this.log.warn('Apple did not return a refresh token');
        return null;
      }
      return seal(this.cfg.tokenKey, JSON.stringify({ c: clientId, t: token }));
    } catch (e) {
      this.log.warn(`Apple code exchange failed: ${e instanceof Error ? e.message : e}`);
      return null;
    }
  }

  /** Revoke a sealed token from `exchangeCode`. True when Apple accepted. */
  async revoke(sealed: string): Promise<boolean> {
    try {
      const { c, t } = JSON.parse(open(this.cfg.tokenKey, sealed)) as { c: string; t: string };
      const r = await this.form('/auth/revoke', {
        client_id: c,
        client_secret: this.clientSecret(c),
        token: t,
        token_type_hint: 'refresh_token',
      });
      if (!r.ok) this.log.warn('Apple refused to revoke the token');
      return r.ok;
    } catch (e) {
      this.log.warn(`Apple revoke failed: ${e instanceof Error ? e.message : e}`);
      return false;
    }
  }
}
