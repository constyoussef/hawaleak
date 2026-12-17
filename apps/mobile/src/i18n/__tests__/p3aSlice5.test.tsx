import { Text } from 'react-native'
import { screen } from '@testing-library/react-native'
import { useLocale } from '@hawaleak/i18n'
import { assertParity, inLocale, sourcePluralProblems } from '@hawaleak/i18n/testing'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { EvidenceStep } from '@/components/owner/EvidenceStep'
import { NavRow } from '@/components/owner/NavRow'
import { ar, en } from '../owner'

describe('P3a-5 owner catalogue parity', () => {
  it('English matches Arabic keys and placeholders', () => {
    assertParity(ar, en, 'en')
    expect(sourcePluralProblems(ar)).toEqual([])
  })
})

function Probe() {
  const { locale, dir } = useLocale()
  return (
    <>
      <Text testID="dir-probe">{`${locale}|${dir}`}</Text>
      <NavRow
        icon="time-outline"
        title={locale === 'en' ? en.placeHome.hoursRow : ar.placeHome.hoursRow}
        onPress={() => undefined}
      />
      <EvidenceStep
        submitLabel={locale === 'en' ? en.common.sendForReview : ar.common.sendForReview}
        onSubmit={async () => undefined}
      />
    </>
  )
}

describe('P3a-5 both-locale rendering and direction', () => {
  it('renders Arabic strings and RTL direction in ar', () => {
    renderUi(inLocale('ar', <Probe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('ar|rtl')
    expect(screen.getByText(ar.placeHome.hoursRow)).toBeTruthy()
    expect(screen.getByText(ar.common.sendForReview)).toBeTruthy()
    expect(screen.getByText(ar.evidenceStep.emptyPhotoRequired)).toBeTruthy()
    expect(screen.getByText(ar.evidenceStep.cameraOnlyHint)).toBeTruthy()
  })

  it('renders English strings and LTR direction in en', () => {
    renderUi(inLocale('en', <Probe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('en|ltr')
    expect(screen.getByText(en.placeHome.hoursRow)).toBeTruthy()
    expect(screen.getByText(en.common.sendForReview)).toBeTruthy()
    expect(screen.getByText(en.evidenceStep.emptyPhotoRequired)).toBeTruthy()
    expect(screen.getByText(en.evidenceStep.cameraOnlyHint)).toBeTruthy()
  })
})
