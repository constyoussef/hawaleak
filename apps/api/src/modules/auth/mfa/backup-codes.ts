import { createHash, randomInt } from 'node:crypto'

export const BACKUP_CODE_COUNT = 8
/** No 0/o, 1/l/i: easy to read off paper. 10 characters ≈ 49 bits. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const LENGTH = 10

/** Shown to the user as `xxxxx-xxxxx`. */
export function newBackupCodes(count = BACKUP_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const chars = Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
    return `${chars.slice(0, 5)}-${chars.slice(5)}`
  })
}

/** Case, spaces and dashes don't matter when typing one back. */
export function normalizeBackupCode(input: string): string | null {
  const clean = input.replace(/[\s-]/g, '').toLowerCase()
  return clean.length === LENGTH && [...clean].every((c) => ALPHABET.includes(c)) ? clean : null
}

/** Salted with the account id, so equal codes on two accounts don't collide. */
export function hashBackupCode(userId: string, normalized: string): string {
  return createHash('sha256').update(`${userId}:${normalized}`).digest('hex')
}
