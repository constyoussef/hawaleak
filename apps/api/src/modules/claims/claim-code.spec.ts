import { CODE_ALPHABET, formatClaimCode, generateClaimCode, hashClaimCode, normalizeClaimCode } from './claim-code';

describe('claim codes', () => {
  it('generates 8 characters from the safe alphabet', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateClaimCode();
      expect(code).toHaveLength(8);
      expect([...code].every((c) => CODE_ALPHABET.includes(c))).toBe(true);
    }
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
  });

  it('does not repeat', () => {
    const codes = new Set(Array.from({ length: 100 }, generateClaimCode));
    expect(codes.size).toBe(100);
  });

  it('formats as XXXX-XXXX', () => {
    expect(formatClaimCode('ABCD2345')).toBe('ABCD-2345');
  });

  it('normalises case, spaces and dashes', () => {
    expect(normalizeClaimCode(' abcd-2345 ')).toBe('ABCD2345');
    expect(normalizeClaimCode('abcd 2345')).toBe('ABCD2345');
  });

  it.each(['', 'ABCD234', 'ABCD23456', 'ABCD-234O', 'ABCD-2341', 'ABCD-23!5'])('rejects %p', (input) => {
    expect(normalizeClaimCode(input)).toBeNull();
  });

  it('hashes deterministically to sha256 hex', () => {
    expect(hashClaimCode('ABCD2345')).toBe(hashClaimCode('ABCD2345'));
    expect(hashClaimCode('ABCD2345')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashClaimCode('ABCD2345')).not.toBe(hashClaimCode('ABCD2346'));
  });
});
