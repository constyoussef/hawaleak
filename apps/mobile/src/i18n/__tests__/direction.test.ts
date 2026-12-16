import type { I18nManagerLike } from '@hawaleak/i18n'
import { useLanguageStore } from '@/store/useLanguageStore'
import { applyLanguage, reconcileStartupDirection } from '../direction'

jest.mock('expo-updates', () => ({
  reloadAsync: jest.fn(async () => undefined),
}))

function makeManager(initialRTL: boolean): I18nManagerLike & {
  allowRTL: jest.Mock
  forceRTL: jest.Mock
} {
  return {
    isRTL: initialRTL,
    allowRTL: jest.fn(),
    forceRTL: jest.fn(),
  }
}

beforeEach(() => {
  useLanguageStore.setState({ language: 'ar' })
})

describe('reconcileStartupDirection', () => {
  it('forces RTL when Arabic is active and native isRTL is false (Expo Go / stale build)', () => {
    const manager = makeManager(false)
    const res = reconcileStartupDirection('ar', manager)
    expect(res).toEqual({ needsReload: true })
    expect(manager.allowRTL).toHaveBeenCalledWith(true)
    expect(manager.forceRTL).toHaveBeenCalledWith(true)
  })

  it('is a no-op when Arabic is active and native isRTL is already true', () => {
    const manager = makeManager(true)
    const res = reconcileStartupDirection('ar', manager)
    expect(res).toEqual({ needsReload: false })
    expect(manager.allowRTL).not.toHaveBeenCalled()
    expect(manager.forceRTL).not.toHaveBeenCalled()
  })

  it('is a no-op when English is active and native isRTL is false (never forces RTL back on)', () => {
    const manager = makeManager(false)
    const res = reconcileStartupDirection('en', manager)
    expect(res).toEqual({ needsReload: false })
    expect(manager.allowRTL).not.toHaveBeenCalled()
    expect(manager.forceRTL).not.toHaveBeenCalled()
  })

  it('clears RTL when English is active and native isRTL is still true', () => {
    const manager = makeManager(true)
    const res = reconcileStartupDirection('en', manager)
    expect(res).toEqual({ needsReload: true })
    expect(manager.allowRTL).toHaveBeenCalledWith(false)
    expect(manager.forceRTL).toHaveBeenCalledWith(false)
  })
})

describe('applyLanguage', () => {
  it('updates the store, flips native direction, and reloads when direction changes', async () => {
    const manager = makeManager(true)
    const reload = jest.fn(async () => undefined)
    const res = await applyLanguage('en', { manager, reload })

    expect(useLanguageStore.getState().language).toBe('en')
    expect(manager.allowRTL).toHaveBeenCalledWith(false)
    expect(manager.forceRTL).toHaveBeenCalledWith(false)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ needsReload: true, reloaded: true })
  })

  it('skips reload when direction already matches', async () => {
    const manager = makeManager(false)
    const reload = jest.fn(async () => undefined)
    const res = await applyLanguage('en', { manager, reload })

    expect(reload).not.toHaveBeenCalled()
    expect(res).toEqual({ needsReload: false, reloaded: false })
  })

  it('returns reloaded: false when reload fails so the caller can prompt a restart', async () => {
    const manager = makeManager(true)
    const reload = jest.fn(async () => {
      throw new Error('reload unsupported')
    })
    const res = await applyLanguage('en', { manager, reload })
    expect(res).toEqual({ needsReload: true, reloaded: false })
  })
})
