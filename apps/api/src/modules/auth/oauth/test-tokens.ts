import { createSign, generateKeyPairSync, type JsonWebKey, type KeyObject } from 'node:crypto';
import type { FetchLike } from './jwks-verifier';

/** Test helpers: an RSA key pair, a fake JWKS fetch and signed test tokens. No network. */
export type TestKey = { kid: string; privateKey: KeyObject; jwk: JsonWebKey & { kid: string; alg: string; use: string } };

export function makeKey(kid: string): TestKey {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { kid, privateKey, jwk: { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' } };
}

const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

export function sign(key: TestKey, claims: Record<string, unknown>, header: Record<string, unknown> = {}): string {
  const input = `${enc({ alg: 'RS256', kid: key.kid, typ: 'JWT', ...header })}.${enc(claims)}`;
  return `${input}.${createSign('RSA-SHA256').update(input).sign(key.privateKey).toString('base64url')}`;
}

/** A fetch that serves whatever `keys` currently holds, and counts calls. */
export function fakeJwks(keys: () => TestKey[], opts: { cacheControl?: string; status?: number } = {}) {
  const fn = jest.fn(async () => {
    const status = opts.status ?? 200;
    const res = new Response(JSON.stringify({ keys: keys().map((k) => k.jwk) }), {
      status,
      headers: { 'content-type': 'application/json', ...(opts.cacheControl ? { 'cache-control': opts.cacheControl } : {}) },
    });
    return res;
  });
  return fn as unknown as jest.Mock & FetchLike;
}
