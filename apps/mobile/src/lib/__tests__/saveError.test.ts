import { saveErrorMessage, NETWORK_SAVE_MESSAGE, PHOTO_UPLOAD_MESSAGE } from '../saveError'

const http = (status: number, data: Record<string, unknown> = {}) => ({
  response: { status, data },
})

describe('saveErrorMessage', () => {
  const long = 'x'.repeat(200)
  const cases: [string, unknown, string | RegExp][] = [
    ['no response (network)', new Error('Network Error'), NETWORK_SAVE_MESSAGE],
    ['timeout', { code: 'ECONNABORTED', message: 'timeout of 15000ms exceeded' }, NETWORK_SAVE_MESSAGE],
    ['non-error value', undefined, NETWORK_SAVE_MESSAGE],
    ['photo upload failure', new Error('Photo upload failed (500)'), PHOTO_UPLOAD_MESSAGE],
    ['outside every area', http(400, { message: 'Outside every area' }), /برّه مناطق حواليك/],
    ['inactive category', http(400, { message: 'This category is not active' }), 'الفئة دي مش متاحة دلوقتي.'],
    ['401', http(401), /انتهت الجلسة/],
    ['403', http(403), 'حسابك مش مسموح له يعمل كده.'],
    ['409 unknown code', http(409, { message: 'dup' }), 'في مكان شبهه متسجّل قبل كده.'],
    ['409 known code', http(409, { code: 'FLOOR_EXISTS' }), 'الدور ده موجود في المبنى بالفعل.'],
    ['other 400 string', http(400, { message: 'name must be a string' }), 'في بيانات مش مظبوطة: name must be a string'],
    ['other 400 array', http(400, { message: ['lat must be a number', 'x'] }), 'في بيانات مش مظبوطة: lat must be a number'],
    ['400 trimmed', http(400, { message: long }), `في بيانات مش مظبوطة: ${'x'.repeat(80)}…`],
    ['400 no message', http(400), /في بيانات مش مظبوطة/],
    ['500', http(500), 'في مشكلة في السيرفر. البيانات محفوظة، جرّب كمان شوية.'],
    ['503', http(503), /في مشكلة في السيرفر/],
  ]
  const noDraft: [string, unknown, string][] = [
    ['network', new Error('Network Error'), 'الحفظ فشل. اتأكد من النت وجرّب تاني.'],
    ['401', http(401), 'انتهت الجلسة. سجّل دخول تاني.'],
    ['500', http(500), 'في مشكلة في السيرفر. جرّب كمان شوية.'],
    ['403 unchanged', http(403), 'حسابك مش مسموح له يعمل كده.'],
    ['400 unchanged', http(400, { message: 'bad' }), 'في بيانات مش مظبوطة: bad'],
  ]
  it.each(noDraft)('draftKept=false: %s', (_n, error, expected) => {
    expect(saveErrorMessage(error, { draftKept: false })).toBe(expected)
  })

  it.each(cases)('%s', (_n, error, expected) => {
    const out = saveErrorMessage(error)
    if (typeof expected === 'string') expect(out).toBe(expected)
    else expect(out).toMatch(expected)
  })
})
