import { randomInt } from 'crypto'

/** No 0/O, 1/l/I: the password is read out or typed from a message. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'

/**
 * A random one-time password (12 characters, about 70 bits) from a CSPRNG.
 * It is shown to the admin once and only its bcrypt hash is stored; the
 * rider must change it at the first sign-in.
 */
export function generateOneTimePassword(length = 12): string {
  let out = ''
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)]
  return out
}
