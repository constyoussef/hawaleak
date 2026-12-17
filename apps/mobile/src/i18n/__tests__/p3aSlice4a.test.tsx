import { Text } from 'react-native'
import { screen } from '@testing-library/react-native'
import { useLocale } from '@hawaleak/i18n'
import { assertParity, inLocale, sourcePluralProblems } from '@hawaleak/i18n/testing'

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}))

jest.mock('@/hooks/useArea', () => ({
  useArea: () => ({
    data: { id: 'area-1', nameAr: 'فاقوس', nameEn: 'Faqous', categories: [] },
  }),
}))

import { renderUi } from '@/components/ui/__tests__/testUtils'
import { CuisineTiles } from '@/components/restaurants/CuisineTiles'
import { MenuCard } from '@/components/restaurants/MenuCard'
import { CallButton } from '@/components/worlds/shared/CallButton'
import { WorldTopBar } from '@/components/worlds/shared/WorldTopBar'
import { ar as restaurantsAr, en as restaurantsEn } from '../restaurants'
import { ar as worldsSharedAr, en as worldsSharedEn } from '../worldsShared'

describe('P3a-4a catalogues parity', () => {
  it.each([
    ['restaurants', restaurantsAr, restaurantsEn],
    ['worldsShared', worldsSharedAr, worldsSharedEn],
  ] as const)('%s: English matches Arabic keys and placeholders', (_name, ar, en) => {
    assertParity(ar, en, 'en')
    expect(sourcePluralProblems(ar)).toEqual([])
  })
})

function Probe() {
  const { locale, dir } = useLocale()
  return (
    <>
      <Text testID="dir-probe">{`${locale}|${dir}`}</Text>
      <CuisineTiles options={[]} value={null} onChange={() => undefined} />
      <MenuCard uri="https://example.com/menu.jpg" onPress={() => undefined} />
      <CallButton
        phone="01000000000"
        placeId="place-1"
        name="Test Place"
        tint={{ solid: '#000', onSolid: '#fff', fg: '#000', soft: '#eee' }}
        variant="wide"
      />
      <WorldTopBar />
    </>
  )
}

describe('P3a-4a both-locale rendering and direction', () => {
  it('renders Arabic strings and RTL direction in ar', () => {
    renderUi(inLocale('ar', <Probe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('ar|rtl')
    expect(screen.getByText(restaurantsAr.allCuisines)).toBeTruthy()
    expect(screen.getByText(restaurantsAr.openMenu)).toBeTruthy()
    expect(screen.getByText(worldsSharedAr.call)).toBeTruthy()
    expect(screen.getByLabelText(worldsSharedAr.back)).toBeTruthy()
    expect(screen.getByText('فاقوس')).toBeTruthy()
  })

  it('renders English strings and LTR direction in en', () => {
    renderUi(inLocale('en', <Probe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('en|ltr')
    expect(screen.getByText(restaurantsEn.allCuisines)).toBeTruthy()
    expect(screen.getByText(restaurantsEn.openMenu)).toBeTruthy()
    expect(screen.getByText(worldsSharedEn.call)).toBeTruthy()
    expect(screen.getByLabelText(worldsSharedEn.back)).toBeTruthy()
    expect(screen.getByText('Faqous')).toBeTruthy()
  })
})
