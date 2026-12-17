import { I18nProvider } from '@hawaleak/i18n'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import AccountScreen from '@/app/(app)/account'
import { RouteLine, SlideToConfirm } from '@/components/ui'
import { ar, en } from '@/i18n/delivery'
import { applyLanguage, reconcileStartupDirection } from '@/i18n/direction'
import { versionLabel } from '@/lib/appVersion'
import { normalizeDigits } from '@/lib/auth'
import { formatDay } from '@/lib/format'
import { useLanguageStore } from '@/store/useLanguageStore'
import { useRiderStore } from '@/store/useRiderStore'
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
    logout: jest.fn().mockResolvedValue(undefined),
  }
})

function wrap(ui: React.ReactElement, locale: 'ar' | 'en' = 'ar') {
  return render(
    <I18nProvider locale={locale}>
      <ThemeProvider>{ui}</ThemeProvider>
    </I18nProvider>,
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  useLanguageStore.setState({ language: 'ar' })
  useRiderStore.setState({
    profile: {
      id: 'r1',
      displayName: 'أحمد علي',
      phone: '01012345678',
      status: 'ACTIVE',
      available: true,
      mustChangePassword: false,
    } as never,
  })
})

describe('delivery i18n parity', () => {
  const keysOf = (o: object, prefix = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'object' && v !== null ? keysOf(v, `${prefix}${k}.`) : [`${prefix}${k}`],
    )

  it('English has every Arabic key and no extras', () => {
    expect(keysOf(en).sort()).toEqual(keysOf(ar).sort())
  })
})

describe('direction helpers', () => {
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

describe('formatters & digit normalization', () => {
  it('formats day in Arabic and English with Western digits', () => {
    expect(formatDay('2026-12-15T12:00:00Z', 'ar')).toBe('15 ديسمبر')
    expect(formatDay('2026-12-15T12:00:00Z', 'en')).toBe('15 Dec')
    expect(formatDay('not-a-date', 'en')).toBe('')
  })

  it('formats versionLabel in both locales', () => {
    expect(versionLabel('1.0.0', 2, 'ar')).toContain('الإصدار')
    expect(versionLabel('1.0.0', 2, 'en')).toBe('Version 1.0.0 · Build 2')
  })

  it('normalizes Arabic-Indic digits to ASCII', () => {
    expect(normalizeDigits(' ٠١٠١٢٣٤٥٦٧٨ ')).toBe('01012345678')
  })
})

describe('direction-sensitive widgets', () => {
  it('SlideToConfirm and RouteLine render in both Arabic and English', () => {
    const onConfirm = jest.fn()
    const { rerender } = wrap(
      <>
        <SlideToConfirm label="اسحب للتأكيد" onConfirm={onConfirm} />
        <RouteLine
          stops={[
            { kind: 'pickup', caption: 'من', title: 'مطعم' },
            { kind: 'dropoff', caption: 'إلى', title: 'عميل' },
          ]}
        />
      </>,
      'ar',
    )
    expect(screen.getByText('اسحب للتأكيد')).toBeTruthy()

    rerender(
      <I18nProvider locale="en">
        <ThemeProvider>
          <SlideToConfirm label="Slide to confirm" onConfirm={onConfirm} />
          <RouteLine
            stops={[
              { kind: 'pickup', caption: 'From', title: 'Store' },
              { kind: 'dropoff', caption: 'To', title: 'Customer' },
            ]}
          />
        </ThemeProvider>
      </I18nProvider>,
    )
    expect(screen.getByText('Slide to confirm')).toBeTruthy()
  })
})

describe('AccountScreen language switcher', () => {
  it('renders Language section and switches to English', async () => {
    render(
      <I18nProvider store={useLanguageStore}>
        <ThemeProvider>
          <AccountScreen />
        </ThemeProvider>
      </I18nProvider>,
    )

    expect(screen.getByText(ar.languageSection.title)).toBeTruthy()
    expect(screen.getByText(ar.signOut)).toBeTruthy()

    await act(async () => {
      fireEvent.press(screen.getByRole('radio', { name: 'English' }))
    })

    expect(useLanguageStore.getState().language).toBe('en')
    expect(screen.getByText(en.signOut)).toBeTruthy()
  })
})
