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

  it('has the internal-TestFlight EAS project and update url, and the rider identity', () => {
    expect(config.updates?.url).toBe('https://u.expo.dev/60cb2f8f-1b6a-4629-aef4-cb01a6523938')
    expect(config.owner).toBe('constyoussef_dev')
    expect(config.extra?.eas?.projectId).toBe('60cb2f8f-1b6a-4629-aef4-cb01a6523938')
    expect(config.version).toBe('0.2.0')
    expect(config.runtimeVersion).toBe('0.2.0')
    expect(config.ios?.bundleIdentifier).toBe('com.hawaleak.rider')
    expect(config.android?.package).toBe('com.hawaleak.rider')
    expect(config.scheme).toBe('hawaleak-delivery')
  })
})
