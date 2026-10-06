import { Platform } from 'react-native'
import { isLiquidGlassAvailable } from 'expo-glass-effect'
import { resolveGlassMode } from '../glassMode'

jest.mock('expo-glass-effect', () => ({ isLiquidGlassAvailable: jest.fn() }))
const liquidAvailable = isLiquidGlassAvailable as jest.Mock

const setOS = (os: typeof Platform.OS) => Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true })

describe('resolveGlassMode', () => {
  afterEach(() => jest.resetAllMocks())

  it('uses native Liquid Glass on iOS 26+', () => {
    setOS('ios')
    liquidAvailable.mockReturnValue(true)
    expect(resolveGlassMode(false)).toBe('liquid')
  })

  it('falls back to material blur on older iOS', () => {
    setOS('ios')
    liquidAvailable.mockReturnValue(false)
    expect(resolveGlassMode(false)).toBe('blur')
  })

  it('uses a tinted surface on Android without asking for Liquid Glass', () => {
    setOS('android')
    expect(resolveGlassMode(false)).toBe('tint')
    expect(liquidAvailable).not.toHaveBeenCalled()
  })

  it.each(['ios', 'android'] as const)('goes opaque on %s when Reduce Transparency is on', (os) => {
    setOS(os)
    liquidAvailable.mockReturnValue(true)
    expect(resolveGlassMode(true)).toBe('opaque')
  })
})
