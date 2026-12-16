import { Text } from 'react-native'
import { screen } from '@testing-library/react-native'
import { useLocale } from '@hawaleak/i18n'
import { assertParity, inLocale, sourcePluralProblems } from '@hawaleak/i18n/testing'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { Slogan } from '@/components/home/Slogan'
import { MapFilterBar } from '@/components/map/MapFilterBar'
import { MapHeader } from '@/components/map/MapHeader'
import { DEFAULT_MAP_FILTERS } from '@/components/map/mapFeatures'
import { ConfirmDialog, EmptyState, SaveButton, Wordmark } from '@/components/ui'
import { ar as homeAr, en as homeEn } from '../home'
import { ar as mapAr, en as mapEn } from '../map'
import { ar as uiAr, en as uiEn } from '../ui'

describe('P3a-2 catalogues parity', () => {
  it.each([
    ['home', homeAr, homeEn],
    ['map', mapAr, mapEn],
    ['ui', uiAr, uiEn],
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
      <Wordmark />
      <Slogan />
      <EmptyState title="Empty" />
      <SaveButton saved={false} onToggle={() => undefined} />
      <MapHeader onSearchPress={() => undefined} />
      <MapFilterBar
        filters={DEFAULT_MAP_FILTERS}
        onChange={() => undefined}
        categories={[]}
      />
      <ConfirmDialog
        visible
        title="Confirm"
        confirmLabel="Yes"
        onConfirm={() => undefined}
        onCancel={() => undefined}
      />
    </>
  )
}

describe('P3a-2 both-locale rendering and direction', () => {
  it('renders Arabic strings and RTL direction in ar', () => {
    renderUi(inLocale('ar', <Probe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('ar|rtl')
    expect(screen.getByText(uiAr.wordmark)).toBeTruthy()
    expect(screen.getByText(homeAr.slogan.line1)).toBeTruthy()
    expect(screen.getByText(mapAr.openNowChip)).toBeTruthy()
    expect(screen.getByText(uiAr.cancel)).toBeTruthy()
    expect(screen.getByLabelText(uiAr.save)).toBeTruthy()
  })

  it('renders English strings and LTR direction in en', () => {
    renderUi(inLocale('en', <Probe />))
    expect(screen.getByTestId('dir-probe').props.children).toBe('en|ltr')
    expect(screen.getByText(uiEn.wordmark)).toBeTruthy()
    expect(screen.getByText(homeEn.slogan.line1)).toBeTruthy()
    expect(screen.getByText(mapEn.openNowChip)).toBeTruthy()
    expect(screen.getByText(uiEn.cancel)).toBeTruthy()
    expect(screen.getByLabelText(uiEn.save)).toBeTruthy()
  })
})
