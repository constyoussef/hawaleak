import { Text } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { screen } from '@testing-library/react-native'
import { useLocale } from '@hawaleak/i18n'
import { assertParity, inLocale, sourcePluralProblems } from '@hawaleak/i18n/testing'

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}))
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { PlaceTopBar } from '@/components/places/PlaceTopBar'
import { ReelHeader } from '@/components/reels/ReelHeader'
import { ReelPrimaryCTA } from '@/components/reels/ReelPrimaryCTA'
import { ar as placeAr, en as placeEn } from '../place'
import { ar as doctorsAr, en as doctorsEn } from '../doctors'
import { ar as reelsAr, en as reelsEn } from '../reels'

describe('P3a-3 catalogues parity', () => {
  it.each([
    ['place', placeAr, placeEn],
    ['doctors', doctorsAr, doctorsEn],
    ['reels', reelsAr, reelsEn],
  ] as const)('%s: English matches Arabic keys and placeholders', (_name, ar, en) => {
    assertParity(ar, en, 'en')
    expect(sourcePluralProblems(ar)).toEqual([])
  })
})

function Probe() {
  const { locale, dir } = useLocale()
  const opacity = useSharedValue(1)
  return (
    <>
      <Text testID="dir-probe">{`${locale}|${dir}`}</Text>
      <PlaceTopBar
        name="Test Place"
        saved={false}
        onToggleSave={() => undefined}
        visible
        barStyle={{ opacity: opacity.value }}
        top={0}
        height={56}
      />
      <ReelHeader hasVideo isMuted onSoundToggle={() => undefined} />
      <ReelPrimaryCTA onGoNow={() => undefined} onInfoPress={() => undefined} />
    </>
  )
}

describe('P3a-3 both-locale rendering and direction', () => {
  it('renders Arabic strings and RTL direction in ar', () => {
    renderUi(inLocale('ar', <Probe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('ar|rtl')
    expect(screen.getByLabelText(placeAr.back)).toBeTruthy()
    expect(screen.getByLabelText(placeAr.save)).toBeTruthy()
    expect(screen.getByLabelText(reelsAr.profile)).toBeTruthy()
    expect(screen.getByText(reelsAr.wordmark)).toBeTruthy()
    expect(screen.getByLabelText(reelsAr.unmuteA11y)).toBeTruthy()
    expect(screen.getByText(reelsAr.goNow)).toBeTruthy()
    expect(screen.getByLabelText(reelsAr.infoA11y)).toBeTruthy()
  })

  it('renders English strings and LTR direction in en', () => {
    renderUi(inLocale('en', <Probe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('en|ltr')
    expect(screen.getByLabelText(placeEn.back)).toBeTruthy()
    expect(screen.getByLabelText(placeEn.save)).toBeTruthy()
    expect(screen.getByLabelText(reelsEn.profile)).toBeTruthy()
    expect(screen.getByText(reelsEn.wordmark)).toBeTruthy()
    expect(screen.getByLabelText(reelsEn.unmuteA11y)).toBeTruthy()
    expect(screen.getByText(reelsEn.goNow)).toBeTruthy()
    expect(screen.getByLabelText(reelsEn.infoA11y)).toBeTruthy()
  })
})
