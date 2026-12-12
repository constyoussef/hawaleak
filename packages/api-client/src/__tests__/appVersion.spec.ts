/**
 * Tests for the version header helpers, ported from
 * apps/mobile/src/lib/__tests__/appVersion.test.ts.
 */
import { APP_VERSION_HEADER, appVersionHeader, isUpdateRequired } from '../appVersion'

describe('appVersionHeader', () => {
  it('joins the native version and the JS build', () => {
    expect(appVersionHeader('1.0.0', 7)).toBe('1.0.0+7')
  })

  it('falls back when the native version is unknown', () => {
    expect(appVersionHeader(undefined, 3)).toBe('0.0.0+3')
  })

  it('matches the format the API parses', () => {
    // apps/api/src/common/app-version.middleware.ts: /^[^+\s]+\+(\d{1,9})$/
    expect(appVersionHeader('1.2.3', 9)).toMatch(/^[^+\s]+\+(\d{1,9})$/)
  })

  it('uses the header name the API reads', () => {
    expect(APP_VERSION_HEADER).toBe('X-App-Version')
  })
})

describe('isUpdateRequired', () => {
  it('is true for 426 UPDATE_REQUIRED', () => {
    expect(isUpdateRequired({ response: { status: 426, data: { code: 'UPDATE_REQUIRED' } } })).toBe(true)
  })

  it('is false for other statuses, codes and shapes', () => {
    expect(isUpdateRequired({ response: { status: 426, data: { code: 'OTHER' } } })).toBe(false)
    expect(isUpdateRequired({ response: { status: 401, data: { code: 'UPDATE_REQUIRED' } } })).toBe(false)
    expect(isUpdateRequired(new Error('Network Error'))).toBe(false)
    expect(isUpdateRequired(null)).toBe(false)
  })
})
