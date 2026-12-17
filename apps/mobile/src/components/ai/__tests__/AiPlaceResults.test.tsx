import { fireEvent } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ai } from '@/i18n/ai'
import { paperResults } from '@/lib/ai/mockData'
import { AiPlaceResults } from '../AiPlaceResults'

const items = paperResults(new Date('2026-12-16T10:00:00Z'))

describe('AiPlaceResults', () => {
  it('shows the unknown-availability line on every card and never a yes', () => {
    const { getAllByText, queryByText } = renderUi(
      <AiPlaceResults
        items={items}
        hideConfidence={false}
        onSelect={() => {}}
      />,
    )
    expect(getAllByText(ai.availability.unknown)).toHaveLength(items.length)
    expect(queryByText(ai.availability.verified)).toBeNull()
    expect(queryByText(ai.availability.business_reported)).toBeNull()
  })

  it('shows a confidence label per card, and hides them when asked (medicine)', () => {
    const shown = renderUi(
      <AiPlaceResults
        items={items}
        hideConfidence={false}
        onSelect={() => {}}
      />,
    )
    expect(shown.getByText(ai.confidence.high)).toBeTruthy()
    expect(shown.getByText(ai.confidence.medium)).toBeTruthy()
    expect(shown.getByText(ai.confidence.low)).toBeTruthy()
    shown.unmount()
    const hidden = renderUi(
      <AiPlaceResults items={items} hideConfidence onSelect={() => {}} />,
    )
    expect(hidden.queryByText(ai.confidence.high)).toBeNull()
  })

  it('shows straight-line distance and reports taps by place id', () => {
    const onSelect = jest.fn()
    const { getByText } = renderUi(
      <AiPlaceResults
        items={items}
        hideConfidence={false}
        onSelect={onSelect}
      />,
    )
    expect(getByText(ai.distance.about({ km: '0.8' }))).toBeTruthy()
    fireEvent.press(getByText(ai.distance.about({ km: '0.8' })))
    expect(onSelect).toHaveBeenCalledWith(items[0]?.placeId)
  })
})
