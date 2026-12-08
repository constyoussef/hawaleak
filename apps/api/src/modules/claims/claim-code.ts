import { createHash, randomInt } from 'crypto';

/** No 0/O/1/I/L — codes are read off a printed card and typed by hand. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 8;
export const CODE_TTL_MS = 30 * 86_400_000;

/** 8 random characters from the alphabet, using the CSPRNG. */
export function generateClaimCode(): string {
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return out;
}

/** `ABCD2345` → `ABCD-2345`. */
export const formatClaimCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** Uppercase, spaces and dashes removed; null when it is not a well-formed code. */
export function normalizeClaimCode(input: string): string | null {
  const code = (input ?? '').toUpperCase().replace(/[\s-]/g, '');
  if (code.length !== CODE_LENGTH) return null;
  return [...code].every((c) => CODE_ALPHABET.includes(c)) ? code : null;
}

/** Only this hash is stored; the plain code is shown to staff once. */
export const hashClaimCode = (code: string) => createHash('sha256').update(code).digest('hex');
