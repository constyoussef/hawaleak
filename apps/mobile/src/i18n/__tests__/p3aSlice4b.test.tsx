import { Text } from 'react-native'
import { screen } from '@testing-library/react-native'
import { useLocale } from '@hawaleak/i18n'
import { assertParity, inLocale, sourcePluralProblems } from '@hawaleak/i18n/testing'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { NoiseMeter } from '@/components/worlds/cafe/NoiseMeter'
import { answerKicker } from '@/components/worlds/pharmacy/answer'
import { ar, en } from '../worlds'

describe('P3a-4b worlds catalogue parity', () => {
  it('English matches Arabic keys and placeholders', () => {
    assertParity(ar, en, 'en')
    expect(sourcePluralProblems(ar)).toEqual([])
  })

  it('answerKicker returns localized strings', () => {
    expect(
      answerKicker({ state: 'open', is24h: true }, { night: true, usedLocation: true, filtered: false }, 'ar'),
    ).toBe(ar.pharmacy.kickerNearest24h)
    expect(
      answerKicker({ state: 'open', is24h: true }, { night: true, usedLocation: true, filtered: false }, 'en'),
    ).toBe(en.pharmacy.kickerNearest24h)
  })
})

function Probe() {
  const { locale, dir } = useLocale()
  return (
    <>
      <Text testID="dir-probe">{`${locale}|${dir}`}</Text>
      <NoiseMeter
        index={1}
        count={3}
        label={locale === 'en' ? 'Moderate' : 'متوسط'}
        tint={{ solid: '#000', onSolid: '#fff', fg: '#000', soft: '#eee' }}
      />
    </>
  )
}

describe('P3a-4b both-locale rendering and direction', () => {
  it('renders Arabic strings and RTL direction in ar', () => {
    renderUi(inLocale('ar', <Probe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('ar|rtl')
    expect(screen.getByLabelText('الضوضاء: متوسط')).toBeTruthy()
  })

  it('renders English strings and LTR direction in en', () => {
    renderUi(inLocale('en', <Probe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('en|ltr')
    expect(screen.getByLabelText('Noise: Moderate')).toBeTruthy()
  })
})
