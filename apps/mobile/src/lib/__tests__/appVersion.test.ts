import { JS_BUILD, appVersionHeader, isUpdateRequired, storeUrlFor } from '../appVersion'

describe('appVersionHeader', () => {
  it('joins the native version and the JS build', () => {
    expect(appVersionHeader('1.0.0', 7)).toBe('1.0.0+7')
  })

  it('defaults to the current JS_BUILD', () => {
    expect(appVersionHeader('1.0.0')).toBe(`1.0.0+${JS_BUILD}`)
  })

  it('falls back when the native version is unknown', () => {
    expect(appVersionHeader(undefined, 3)).toBe('0.0.0+3')
  })

  it('matches the format the API parses', () => {
    // apps/api/src/common/app-version.middleware.ts: /^[^+\s]+\+(\d{1,9})$/
    expect(appVersionHeader('1.2.3')).toMatch(/^[^+\s]+\+(\d{1,9})$/)
  })
})

describe('JS_BUILD', () => {
  it('is a positive integer', () => {
    expect(Number.isInteger(JS_BUILD) && JS_BUILD > 0).toBe(true)
  })
})

describe('isUpdateRequired', () => {
  it('is true for 426 UPDATE_REQUIRED', () => {
    expect(isUpdateRequired({ response: { status: 426, data: { code: 'UPDATE_REQUIRED' } } })).toBe(true)
  })

  it.each([
    ['another 426', { response: { status: 426, data: {} } }],
    ['a 400', { response: { status: 400, data: { code: 'UPDATE_REQUIRED' } } }],
    ['a network error', { message: 'Network Error' }],
    ['null', null],
    ['undefined', undefined],
  ])('is false for %s', (_, error) => {
    expect(isUpdateRequired(error)).toBe(false)
  })
})

describe('storeUrlFor', () => {
  const urls = { ios: 'itms-beta://', android: 'https://play.google.com/store/apps/details?id=x' }

  it('picks the platform URL', () => {
    expect(storeUrlFor('ios', urls)).toBe('itms-beta://')
    expect(storeUrlFor('android', urls)).toBe(urls.android)
  })

  it('returns null when missing or empty', () => {
    expect(storeUrlFor('web', urls)).toBeNull()
    expect(storeUrlFor('ios', undefined)).toBeNull()
    expect(storeUrlFor('android', { android: '' })).toBeNull()
  })
})
