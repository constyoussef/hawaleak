import { claimCodeComplete, normalizeClaimCodeInput, ownerAuthError } from '../ownerAuth'

const http = (status: number, message?: unknown) => ({ response: { status, data: { message } } })

describe('normalizeClaimCodeInput', () => {
  it('uppercases and adds the dash', () => {
    expect(normalizeClaimCodeInput('abcd2345')).toBe('ABCD-2345')
  })
  it('accepts with or without dash and spaces', () => {
    expect(normalizeClaimCodeInput('abcd-2345')).toBe('ABCD-2345')
    expect(normalizeClaimCodeInput(' ab cd 23 45 ')).toBe('ABCD-2345')
  })
  it('does not add a dash too early, and caps at 8 characters', () => {
    expect(normalizeClaimCodeInput('abcd')).toBe('ABCD')
    expect(normalizeClaimCodeInput('abcd23456789')).toBe('ABCD-2345')
  })
  it('reads Arabic digits and drops symbols', () => {
    expect(normalizeClaimCodeInput('ab#cd٢٣٤٥')).toBe('ABCD-2345')
  })
  it('knows when it is complete', () => {
    expect(claimCodeComplete('ABCD-2345')).toBe(true)
    expect(claimCodeComplete('ABCD-234')).toBe(false)
  })
})

describe('ownerAuthError', () => {
  it('maps the API errors', () => {
    expect(ownerAuthError(http(400, 'Invalid or expired code'))).toMatch(/الكود ده مش صالح/)
    expect(ownerAuthError(http(400, 'Invalid code'))).toMatch(/الكود ده مش صالح/)
    expect(ownerAuthError(http(400, 'Invalid phone number'))).toBe('رقم الموبايل مش صحيح')
    expect(ownerAuthError(http(401, 'Invalid credentials'))).toBe('الرقم أو كلمة السر غلط')
    expect(ownerAuthError(http(403))).toBe('الحساب ده مش حساب صاحب مكان')
    expect(ownerAuthError(http(409))).toMatch(/الرقم اتسجل لسه/)
    expect(ownerAuthError(http(429))).toMatch(/محاولات كتير/)
  })
  it('maps the co-owner 409s', () => {
    expect(ownerAuthError(http(409, 'Already an owner of this place'))).toBe(
      'انت أصلاً صاحب المكان ده',
    )
    expect(
      ownerAuthError(http(409, 'This place already has the maximum number of owners')),
    ).toBe('المكان ده عليه أصحاب كتير — كلم فريق حواليك')
    expect(
      ownerAuthError(http(409, 'This phone was just registered; sign in, then claim again')),
    ).toMatch(/الرقم اتسجل لسه/)
  })
  it('handles validation message arrays', () => {
    expect(ownerAuthError(http(400, ['password must be longer']))).toMatch(/بيانات مش مظبوطة/)
  })
  it('falls back to the generic message without a response', () => {
    expect(ownerAuthError(new Error('Network Error'))).toMatch(/اتأكد من النت/)
    expect(ownerAuthError(http(500))).toMatch(/اتأكد من النت/)
  })
})
