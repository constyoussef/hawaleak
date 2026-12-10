import { randomBytes } from 'node:crypto'
import { hashBackupCode, newBackupCodes, normalizeBackupCode } from './backup-codes'
import { open, parseMfaKey, seal } from './secret-box'
import { base32Decode, base32Encode, matchTotp, newTotpSecret, otpauthUri, totpAt, totpStep } from './totp'

// RFC 6238 appendix B, SHA-1 key "12345678901234567890" (last 6 of the 8 digits).
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'))
const at = (unix: number) => new Date(unix * 1000)

describe('totp', () => {
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
  ])('matches the RFC 6238 vector at T=%i', (unix, code) => {
    expect(totpAt(RFC_SECRET, totpStep(at(unix)))).toBe(code)
  })

  it('round-trips base32 and makes 160-bit secrets', () => {
    const buf = randomBytes(20)
    expect(base32Decode(base32Encode(buf))).toEqual(buf)
    expect(base32Decode(newTotpSecret())).toHaveLength(20)
    expect(base32Encode(Buffer.from('12345678901234567890'))).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')
  })

  it('accepts one step of drift either side, and says which step matched', () => {
    const now = at(1234567890)
    const step = totpStep(now)
    expect(matchTotp(RFC_SECRET, totpAt(RFC_SECRET, step), now)).toBe(step)
    expect(matchTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 1), now)).toBe(step - 1)
    expect(matchTotp(RFC_SECRET, totpAt(RFC_SECRET, step + 1), now)).toBe(step + 1)
    expect(matchTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 2), now)).toBeNull()
    expect(matchTotp(RFC_SECRET, totpAt(RFC_SECRET, step + 2), now)).toBeNull()
  })

  it('refuses anything that is not 6 digits', () => {
    const now = at(59)
    expect(matchTotp(RFC_SECRET, '28708', now)).toBeNull()
    expect(matchTotp(RFC_SECRET, '2870822', now)).toBeNull()
    expect(matchTotp(RFC_SECRET, 'abcdef', now)).toBeNull()
  })

  it('builds the otpauth URI authenticator apps read', () => {
    expect(otpauthUri('ABC', 'admin@example.com')).toBe(
      'otpauth://totp/Hawaleak%3Aadmin%40example.com?secret=ABC&issuer=Hawaleak&algorithm=SHA1&digits=6&period=30',
    )
  })
})

describe('secret box', () => {
  const key = randomBytes(32)

  it('reads MFA_KEY as 64 hex characters or base64 of 32 bytes; unset means off', () => {
    expect(parseMfaKey(key.toString('hex'))).toEqual(key)
    expect(parseMfaKey(key.toString('base64'))).toEqual(key)
    expect(parseMfaKey(undefined)).toBeNull()
    expect(parseMfaKey('  ')).toBeNull()
    expect(() => parseMfaKey('too-short')).toThrow('MFA_KEY must be 32 bytes')
  })

  it('round-trips, with a fresh IV each time, and never stores the plain text', () => {
    const a = seal(key, 'JBSWY3DPEHPK3PXP')
    const b = seal(key, 'JBSWY3DPEHPK3PXP')
    expect(a).not.toBe(b)
    expect(a).not.toContain('JBSWY3DPEHPK3PXP')
    expect(a.startsWith('v1.')).toBe(true)
    expect(open(key, a)).toBe('JBSWY3DPEHPK3PXP')
  })

  it('fails on a wrong key or a tampered value', () => {
    const sealed = seal(key, 'secret')
    expect(() => open(randomBytes(32), sealed)).toThrow()
    const parts = sealed.split('.')
    parts[3] = Buffer.from('other').toString('base64url')
    expect(() => open(key, parts.join('.'))).toThrow()
  })
})

describe('backup codes', () => {
  it('makes 8 distinct xxxxx-xxxxx codes from an unambiguous alphabet', () => {
    const codes = newBackupCodes()
    expect(codes).toHaveLength(8)
    expect(new Set(codes).size).toBe(8)
    for (const c of codes) expect(c).toMatch(/^[a-hjkmnp-z2-9]{5}-[a-hjkmnp-z2-9]{5}$/)
  })

  it('ignores case, spaces and dashes when typed back; refuses other input', () => {
    expect(normalizeBackupCode(' ABCDE-fghjk ')).toBe('abcdefghjk')
    expect(normalizeBackupCode('abcde fghjk')).toBe('abcdefghjk')
    expect(normalizeBackupCode('123456')).toBeNull()
    expect(normalizeBackupCode('abcde-fghj0')).toBeNull()
  })

  it('hashes per account', () => {
    expect(hashBackupCode('u1', 'abcdefghjk')).not.toBe(hashBackupCode('u2', 'abcdefghjk'))
    expect(hashBackupCode('u1', 'abcdefghjk')).toMatch(/^[0-9a-f]{64}$/)
  })
})
