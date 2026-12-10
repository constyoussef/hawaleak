import {
  CLAIM_STATE,
  claimError,
  duplicateMatchesOf,
  isOpenClaim,
  reasonText,
  retryAfter,
  signupError,
} from '../ownerClaims'
import { businessFormReady, createDraftBody, duplicatesQuery, EMPTY_BUSINESS_FORM } from '../addBusiness'

const http = (status: number, message?: unknown, extra: object = {}) => ({
  response: { status, data: { message, ...extra } },
})

describe('claimError', () => {
  it('maps the claim and draft refusals to Arabic', () => {
    expect(claimError(http(409, 'You already have an open claim on this business'))).toMatch(/طلب مفتوح/)
    expect(claimError(http(409, 'You already manage this business'))).toMatch(/أصلاً صاحب/)
    expect(claimError(http(409, 'This photo was already used'))).toMatch(/صورة جديدة/)
    expect(claimError(http(409, 'You already have the maximum number of drafts under way'))).toMatch(/تحت المراجعة/)
  })

  it('422 outside the service area', () => {
    expect(claimError(http(422, 'Hawaleak does not cover this location yet'))).toMatch(/المناطق اللي بنغطيها/)
  })

  it('429 daily limit differs from the throttler', () => {
    expect(claimError(http(429, 'Too many claims today, try again tomorrow'))).toMatch(/للحد اليومي/)
    expect(claimError(http(429, 'Too many submissions today, try again tomorrow'))).toMatch(/للحد اليومي/)
    expect(claimError(http(429, 'ThrottlerException: Too Many Requests'))).toMatch(/استنى شوية/)
  })

  it('a recent rejection says when to try again', () => {
    const msg = claimError(
      http(409, 'Your last claim on this business was rejected. You can try again after 2026-12-20T10:00:00.000Z'),
    )
    expect(msg).toMatch(/اترفض قبل كده/)
    expect(msg).toMatch(/2026|٢٠٢٦/)
  })

  it('photo problems ask for a new photo', () => {
    expect(claimError(http(400, 'The photo is too old, take a new one'))).toMatch(/قديمة/)
    expect(claimError(http(400, 'Upload the photo first'))).toMatch(/مترفعتش/)
  })

  it('no response is the network message; unknown statuses are generic', () => {
    expect(claimError(new Error('x'))).toMatch(/النت/)
    expect(claimError(http(500))).toMatch(/النت/)
  })
})

describe('signupError', () => {
  it('409: the phone exists, in Arabic, without saying what kind of account', () => {
    const msg = signupError(http(409, 'This phone number is already registered'))
    expect(msg).toMatch(/متسجل قبل كده/)
    expect(msg).not.toMatch(/owner|admin|صاحب/i)
  })
  it('400 phone, 400 password, 429, 404', () => {
    expect(signupError(http(400, 'Invalid phone number'))).toBe('رقم الموبايل مش صحيح')
    expect(signupError(http(400, ['password must be longer than or equal to 8 characters']))).toMatch(/8 حروف/)
    expect(signupError(http(429))).toMatch(/محاولات كتير/)
    expect(signupError(http(404))).toMatch(/مش متاح/)
  })
})

describe('duplicateMatchesOf', () => {
  const match = { id: 'p9', name: 'X', nameAr: null, lat: 1, lng: 1, distanceM: 20, businessStatus: 'ACTIVE', reason: 'name' }
  it('reads the matches off the 409', () => {
    expect(duplicateMatchesOf(http(409, 'This place may already be on Hawaleak', { matches: [match] }))).toEqual([match])
  })
  it('is null for any other error', () => {
    expect(duplicateMatchesOf(http(409, 'x'))).toBeNull()
    expect(duplicateMatchesOf(http(422, 'x', { matches: [match] }))).toBeNull()
    expect(duplicateMatchesOf(new Error('x'))).toBeNull()
  })
})

describe('claim states', () => {
  it('every status has a label and a helper', () => {
    for (const s of ['PENDING', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'APPROVED', 'REJECTED', 'WITHDRAWN'] as const) {
      expect(CLAIM_STATE[s].label).toBeTruthy()
      expect(CLAIM_STATE[s].helper).toBeTruthy()
    }
  })
  it('open means pending, under review or waiting for the claimant', () => {
    expect(['PENDING', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED'].every((s) => isOpenClaim(s as never))).toBe(true)
    expect(['APPROVED', 'REJECTED', 'WITHDRAWN'].some((s) => isOpenClaim(s as never))).toBe(false)
  })
  it('a rejection can be retried 7 days after it was decided; nothing else has a retry date', () => {
    expect(retryAfter({ status: 'REJECTED', decidedAt: '2026-12-01T00:00:00.000Z' })?.toISOString()).toBe(
      '2026-12-08T00:00:00.000Z',
    )
    expect(retryAfter({ status: 'APPROVED', decidedAt: '2026-12-01T00:00:00.000Z' })).toBeNull()
    expect(retryAfter({ status: 'REJECTED', decidedAt: null })).toBeNull()
  })
  it('shows the reason of a rejection only, never the withdrawal marker', () => {
    expect(reasonText({ status: 'REJECTED', reason: 'duplicate' })).toBe('duplicate')
    expect(reasonText({ status: 'WITHDRAWN', reason: 'claimant' })).toBeNull()
  })
})

describe('add-business form', () => {
  const full = { ...EMPTY_BUSINESS_FORM, categoryId: 'cat_pharmacy', nameAr: ' صيدلية النور ', phone: ' 01012345678 ', lat: 30, lng: 31 }
  it('needs a category, the Arabic name, a phone and a position', () => {
    expect(businessFormReady(EMPTY_BUSINESS_FORM)).toBe(false)
    expect(businessFormReady(full)).toBe(true)
    expect(businessFormReady({ ...full, lat: null })).toBe(false)
    expect(businessFormReady({ ...full, nameAr: '  ' })).toBe(false)
  })
  it('the Arabic name stands in when there is no English one', () => {
    expect(createDraftBody(full, ['p1'])).toEqual({
      name: 'صيدلية النور',
      nameAr: 'صيدلية النور',
      primaryCategoryId: 'cat_pharmacy',
      lat: 30,
      lng: 31,
      phone: '01012345678',
      notDuplicateOf: ['p1'],
    })
    expect(createDraftBody({ ...full, name: 'Al Nour' }, []).name).toBe('Al Nour')
    expect(duplicatesQuery(full).name).toBe('صيدلية النور')
  })
})
