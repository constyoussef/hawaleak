import type { ConfigContext } from 'expo/config'
import createConfig from '../../../app.config'

const config = createConfig({ config: {} } as ConfigContext)

describe('app.config', () => {
  it('declares no permissions or usage strings', () => {
    expect(config.android?.permissions).toEqual([])
    const plist = (config.ios?.infoPlist ?? {}) as Record<string, unknown>
    expect(Object.keys(plist).filter((k) => /UsageDescription$/.test(k))).toEqual([])
    expect(config.ios?.infoPlist).not.toHaveProperty('UIBackgroundModes')
  })

  it('has no OTA url or EAS project, and the rider identity', () => {
    expect(config.updates).toBeUndefined()
    expect(config.extra?.eas).toBeUndefined()
    expect(config.version).toBe('0.1.0')
    expect(config.runtimeVersion).toBe('0.1.0')
    expect(config.ios?.bundleIdentifier).toBe('com.hawaleak.rider')
    expect(config.android?.package).toBe('com.hawaleak.rider')
    expect(config.scheme).toBe('hawaleak-delivery')
  })
})
