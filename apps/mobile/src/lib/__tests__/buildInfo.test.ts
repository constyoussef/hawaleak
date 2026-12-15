jest.mock('expo-updates', () => ({}))
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }))

import { buildDetails, buildDetailsText, formatUpdateDate, ltr, versionLabel } from '../buildInfo'

describe('buildInfo', () => {
  it('versionLabel isolates the numbers inside the Arabic sentence', () => {
    expect(versionLabel('1.0.0', 9)).toBe(`الإصدار ${ltr('1.0.0')} · بناء ${ltr('9')}`)
    expect(versionLabel('1.0.0', 9).replace(/[⁦⁩]/g, '')).toBe('الإصدار 1.0.0 · بناء 9')
    expect(versionLabel(undefined, 3)).toContain('0.0.0')
  })

  it('shows "مدمج" for an embedded launch', () => {
    const d = buildDetails({ updateId: null, isEmbeddedLaunch: true, channel: 'production', runtimeVersion: '1.0.0', createdAt: null })
    expect(d).toEqual({ updateId: 'مدمج', channel: 'production', runtimeVersion: '1.0.0', updateDate: '—' })
  })

  it('shortens the update id to 8 characters for an OTA launch', () => {
    const d = buildDetails({
      updateId: 'abcdef12-3456-7890-abcd-ef1234567890',
      isEmbeddedLaunch: false,
      channel: 'production',
      runtimeVersion: '1.0.0',
      createdAt: new Date(2026, 11, 11, 9, 5),
    })
    expect(d.updateId).toBe('abcdef12')
    expect(d.updateDate).toBe('2026-12-11 09:05')
    expect(buildDetailsText(d)).toContain('abcdef12')
  })

  it('formatUpdateDate handles missing and invalid dates', () => {
    expect(formatUpdateDate(null)).toBe('—')
    expect(formatUpdateDate(new Date('x'))).toBe('—')
  })
})
