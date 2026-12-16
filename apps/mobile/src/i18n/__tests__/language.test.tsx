import { Text } from 'react-native'
import { render, screen, act } from '@testing-library/react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { I18nProvider, useLocale, useT } from '@hawaleak/i18n'
import { assertParity, inLocale, sourcePluralProblems } from '@hawaleak/i18n/testing'
import { useLanguageStore } from '@/store/useLanguageStore'
import { account, accountCatalogue, ar, en } from '../account'

describe('account catalogue', () => {
  it('English matches the Arabic source in keys and placeholders', () => {
    assertParity(ar, en, 'en')
    expect(sourcePluralProblems(ar)).toEqual([])
  })

  it('keeps the Arabic text and the placeholder behaviour', () => {
    expect(account.title).toBe('حسابي')
    expect(account.work.myAdditionsRecent({ n: '3' })).toBe('3 في آخر 7 أيام')
    expect(account.work.myRequestsOpen({ n: '2' })).toBe('2 مفتوح')
    expect(accountCatalogue.bind('en').work.myRequestsOpen({ n: '2' })).toBe('2 open')
  })
})

function Probe() {
  const { locale, dir, t } = useT(accountCatalogue, { strict: true })
  const { format } = useLocale()
  return (
    <Text testID="probe">{`${locale}|${dir}|${t('title')}|${t('work.myAdditionsRecent', { n: 1 })}|${format.number(1234.5)}`}</Text>
  )
}

describe('provider', () => {
  it('is Arabic without a provider and in both locales with one', () => {
    render(<Probe />)
    expect(screen.getByTestId('probe').props.children).toBe('ar|rtl|حسابي|1 في آخر 7 أيام|1,234.5')
    screen.unmount()
    render(inLocale('en', <Probe />))
    expect(screen.getByTestId('probe').props.children).toBe('en|ltr|My account|1 in the last 7 days|1,234.5')
  })

  it('follows the language store', () => {
    render(
      <I18nProvider store={useLanguageStore}>
        <Probe />
      </I18nProvider>,
    )
    expect(screen.getByTestId('probe').props.children).toContain('ar|rtl')
    act(() => useLanguageStore.getState().setLanguage('en'))
    expect(screen.getByTestId('probe').props.children).toContain('en|ltr')
    act(() => useLanguageStore.getState().setLanguage('ar'))
  })
})

describe('language store', () => {
  it('defaults to Arabic, persists under hawaleak-language, ignores unknown codes', async () => {
    expect(useLanguageStore.getState().language).toBe('ar')
    act(() => useLanguageStore.getState().setLanguage('en'))
    await new Promise((r) => setTimeout(r, 0))
    const raw = await AsyncStorage.getItem('hawaleak-language')
    expect(JSON.parse(raw as string).state).toEqual({ language: 'en' })
    act(() => useLanguageStore.getState().setLanguage('fr' as never))
    expect(useLanguageStore.getState().language).toBe('en')
    act(() => useLanguageStore.getState().setLanguage('ar'))
  })

  it('rehydrates a stored choice and rejects a bad stored value', async () => {
    await AsyncStorage.setItem('hawaleak-language', JSON.stringify({ state: { language: 'en' }, version: 0 }))
    await useLanguageStore.persist.rehydrate()
    expect(useLanguageStore.getState().language).toBe('en')
    await AsyncStorage.setItem('hawaleak-language', JSON.stringify({ state: { language: 'xx' }, version: 0 }))
    await useLanguageStore.persist.rehydrate()
    expect(useLanguageStore.getState().language).toBe('en')
    act(() => useLanguageStore.getState().setLanguage('ar'))
  })
})
