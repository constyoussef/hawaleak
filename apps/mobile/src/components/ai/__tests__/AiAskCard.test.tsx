import { fireEvent } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { inLocale } from '@hawaleak/i18n/testing'
import { aiEntry, aiEntryCatalogue } from '@/i18n/aiEntry'
import { AiAskCard } from '../AiAskCard'

describe('AiAskCard', () => {
  it('search variant shows title, body and a button that fires onPress', () => {
    const onPress = jest.fn()
    const { getByText, getByRole } = renderUi(
      <AiAskCard variant="search" query="صيدلية" onPress={onPress} />,
    )
    expect(getByText(aiEntry.search.title)).toBeTruthy()
    expect(getByText(aiEntry.search.body)).toBeTruthy()
    fireEvent.press(getByRole('button', { name: aiEntry.search.button }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('home variant is one button row that fires onPress', () => {
    const onPress = jest.fn()
    const { getByText, getByRole } = renderUi(
      <AiAskCard variant="home" onPress={onPress} />,
    )
    expect(getByText(aiEntry.home.subtitle)).toBeTruthy()
    fireEvent.press(getByRole('button', { name: aiEntry.home.title }))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('follows the English locale', () => {
    const en = aiEntryCatalogue.bind('en')
    const { getByText, getByRole, queryByText } = renderUi(
      inLocale('en', <AiAskCard variant="search" onPress={jest.fn()} />),
    )
    expect(getByText(en.search.title)).toBeTruthy()
    expect(getByRole('button', { name: en.search.button })).toBeTruthy()
    expect(queryByText(aiEntry.search.title)).toBeNull()
  })
})
