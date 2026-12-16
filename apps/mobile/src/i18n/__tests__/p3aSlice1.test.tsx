import { Text } from 'react-native'
import { screen } from '@testing-library/react-native'
import { useLocale } from '@hawaleak/i18n'
import { assertParity, inLocale, sourcePluralProblems } from '@hawaleak/i18n/testing'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { HomeSearch } from '@/components/home/HomeSearch'
import { ScreenTitle } from '@/components/navigation/ScreenTitle'
import { NoAreaPanel } from '@/components/areas/NoAreaPanel'
import { ar as areasAr, en as areasEn } from '../areas'
import { ar as authAr, en as authEn } from '../auth'
import { ar as navAr, en as navEn } from '../navigation'
import { ar as savedAr, en as savedEn } from '../saved'
import { ar as searchAr, en as searchEn } from '../search'
import { ar as tabsAr, en as tabsEn } from '../tabs'
import { ar as updateAr, en as updateEn } from '../update'

describe('P3a-1 catalogues parity', () => {
  it.each([
    ['auth', authAr, authEn],
    ['areas', areasAr, areasEn],
    ['search', searchAr, searchEn],
    ['saved', savedAr, savedEn],
    ['tabs', tabsAr, tabsEn],
    ['update', updateAr, updateEn],
    ['navigation', navAr, navEn],
  ] as const)('%s: English matches Arabic keys and placeholders', (_name, ar, en) => {
    assertParity(ar, en, 'en')
    expect(sourcePluralProblems(ar)).toEqual([])
  })
})

function DirectionProbe() {
  const { locale, dir, isRTL } = useLocale()
  return (
    <>
      <Text testID="dir-probe">{`${locale}|${dir}|${isRTL ? 'rtl' : 'ltr'}`}</Text>
      <ScreenTitle title="Test" onBack={() => undefined} />
      <HomeSearch placeholder="Placeholder" onPress={() => undefined} />
      <NoAreaPanel start={null} areas={[]} onSelect={() => undefined} />
    </>
  )
}

describe('P3a-1 both-locale rendering and direction', () => {
  it('renders Arabic strings and RTL direction in ar', () => {
    renderUi(inLocale('ar', <DirectionProbe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('ar|rtl|rtl')
    expect(screen.getByLabelText(navAr.back)).toBeTruthy()
    expect(screen.getByLabelText(searchAr.homeSearchLabel)).toBeTruthy()
    expect(screen.getByText(areasAr.emptyTitle)).toBeTruthy()
  })

  it('renders English strings and LTR direction in en', () => {
    renderUi(inLocale('en', <DirectionProbe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('en|ltr|ltr')
    expect(screen.getByLabelText(navEn.back)).toBeTruthy()
    expect(screen.getByLabelText(searchEn.homeSearchLabel)).toBeTruthy()
    expect(screen.getByText(areasEn.emptyTitle)).toBeTruthy()
  })
})
