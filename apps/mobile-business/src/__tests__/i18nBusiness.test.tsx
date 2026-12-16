import { I18nProvider } from '@hawaleak/i18n'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import Account from '@/app/(app)/account'
import { ar as accAr, en as accEn } from '@/i18n/businessAccount'
import { ar as authAr, en as authEn } from '@/i18n/businessAuth'
import { ar, en } from '@/i18n/businessCore'
import { applyLanguage, reconcileStartupDirection } from '@/i18n/direction'
import { versionLabel } from '@/lib/appVersion'
import { normalizeDigits } from '@/lib/auth'
import { useBusinessStore } from '@/store/useBusinessStore'
import { useLanguageStore } from '@/store/useLanguageStore'
import { ThemeProvider } from '@/theme'

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}))

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.0.0' } },
}))

jest.mock('expo-updates', () => ({
  reloadAsync: jest.fn().mockResolvedValue(undefined),
}))

jest.mock('@/lib/auth', () => {
  const actual = jest.requireActual('@/lib/auth')
  return {
    ...actual,
    session: {
      getState: () => ({
        status: 'signedIn',
        session: { user: { id: 'u1', phone: '01012345678', role: 'PLACE_OWNER' } },
      }),
    },
    logout: jest.fn().mockResolvedValue(undefined),
    logoutAll: jest.fn().mockResolvedValue(undefined),
  }
})

beforeEach(() => {
  jest.clearAllMocks()
  useLanguageStore.setState({ language: 'ar' })
  useBusinessStore.setState({ items: [], currentId: null })
})

describe('businessCore i18n parity', () => {
  const keysOf = (o: object, prefix = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'object' && v !== null ? keysOf(v, `${prefix}${k}.`) : [`${prefix}${k}`],
    )

  it('English has every Arabic key and no extras', () => {
    expect(keysOf(en).sort()).toEqual(keysOf(ar).sort())
    expect(keysOf(accEn).sort()).toEqual(keysOf(accAr).sort())
    expect(keysOf(authEn).sort()).toEqual(keysOf(authAr).sort())
  })
})

describe('normalizeDigits', () => {
  it('converts Arabic-Indic digits to ASCII', () => {
    expect(normalizeDigits(' ٠١٠١٢٣٤٥٦٧٨ ')).toBe('01012345678')
  })
})

describe('business direction helpers', () => {
  it('reconcileStartupDirection only writes when I18nManager disagrees with language', () => {
    const manager = { isRTL: true, allowRTL: jest.fn(), forceRTL: jest.fn() }
    expect(reconcileStartupDirection('ar', manager)).toEqual({ needsReload: false })
    expect(manager.forceRTL).not.toHaveBeenCalled()

    expect(reconcileStartupDirection('en', manager)).toEqual({ needsReload: true })
    expect(manager.allowRTL).toHaveBeenCalledWith(false)
    expect(manager.forceRTL).toHaveBeenCalledWith(false)
  })

  it('applyLanguage updates language, syncs direction, and reloads on change', async () => {
    const manager = { isRTL: true, allowRTL: jest.fn(), forceRTL: jest.fn() }
    const setLanguage = jest.fn()
    const reload = jest.fn().mockResolvedValue(undefined)

    const res = await applyLanguage('en', { manager, setLanguage, reload })
    expect(setLanguage).toHaveBeenCalledWith('en')
    expect(manager.forceRTL).toHaveBeenCalledWith(false)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ needsReload: true, reloaded: true })
  })
})

describe('versionLabel', () => {
  it('formats versionLabel in Arabic and English', () => {
    expect(versionLabel('1.0.0', 5, 'ar')).toContain('الإصدار')
    expect(versionLabel('1.0.0', 5, 'en')).toBe('Version 1.0.0 · Build 5')
  })
})

describe('Account language switcher', () => {
  it('switches language between Arabic and English', async () => {
    render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, right: 0, bottom: 0, left: 0 },
        }}
      >
        <I18nProvider store={useLanguageStore}>
          <ThemeProvider>
            <Account />
          </ThemeProvider>
        </I18nProvider>
      </SafeAreaProvider>,
    )

    expect(screen.getByText(ar.languageSection.title)).toBeTruthy()
    expect(screen.getByText(/الإصدار/)).toBeTruthy()

    await act(async () => {
      fireEvent.press(screen.getByText('English'))
    })

    expect(useLanguageStore.getState().language).toBe('en')
    expect(screen.getByText('Version 1.0.0 · Build 5')).toBeTruthy()
    expect(screen.getByText(accEn.text.preferences)).toBeTruthy()
    expect(screen.getByText(accEn.text.signOut)).toBeTruthy()
  })
})
