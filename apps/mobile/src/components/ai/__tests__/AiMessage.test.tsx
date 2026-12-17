import { fireEvent } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ai } from '@/i18n/ai'
import { paperResults, pharmacyResults } from '@/lib/ai/mockData'
import type { UserPart } from '@/lib/ai/types'
import { AiMessage } from '../AiMessage'

const NOW = new Date('2026-12-16T10:00:00Z')
let n = 0
const part = (
  type: UserPart['type'],
  ordinal: number,
  payload: object,
): UserPart =>
  ({
    partId: `p${++n}`,
    messageId: 'm',
    ordinal,
    type,
    schemaVersion: 1,
    payload,
    createdAt: '',
  }) as UserPart

const noop = () => {}
const render = (parts: UserPart[], onAction = noop) =>
  renderUi(
    <AiMessage
      role="assistant"
      parts={parts}
      onSelectPlace={noop}
      onAction={onAction}
      onChoose={noop}
    />,
  )

describe('AiMessage actions in cards', () => {
  const cards = pharmacyResults(NOW)
  const first = cards[0]?.placeId ?? ''
  const proposal = (placeId: string) =>
    part('action_proposal', 2, {
      items: [
        { action: 'directions', placeId, labelKey: 'ai.action.directions' },
        { action: 'call', placeId, labelKey: 'ai.action.call' },
        { action: 'whatsapp', placeId, labelKey: 'ai.action.whatsapp' },
        { action: 'save_place', placeId, labelKey: 'ai.action.save_place' },
      ],
    })
  const results = part('place_cards', 1, { items: cards, searchedRadiusKm: 1 })

  it('renders at most 3 proposals as pills inside the card, and no separate block', () => {
    const onAction = jest.fn()
    const { getAllByText, queryByText, getByText } = render(
      [results, proposal(first)],
      onAction,
    )
    expect(getAllByText(ai.action.directions)).toHaveLength(1)
    expect(getAllByText(ai.action.call)).toHaveLength(1)
    expect(getAllByText(ai.action.whatsapp)).toHaveLength(1)
    expect(queryByText(ai.action.save_place)).toBeNull()
    fireEvent.press(getByText(ai.action.call))
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'call', placeId: first }),
      expect.objectContaining({ placeId: first }),
    )
  })

  it('keeps the old block for a proposal whose place has no card', () => {
    const { getByText } = render([
      results,
      part('action_proposal', 2, {
        items: [
          { action: 'call', placeId: 'ghost', labelKey: 'ai.action.call' },
        ],
      }),
    ])
    // No card for "ghost": nothing to name it by, so the block renders nothing visible for it.
    expect(() => getByText(ai.action.call)).toThrow()
  })
})

describe('AiMessage medicine note', () => {
  it('puts the medicineUnknown note before the text and the cards', () => {
    const parts = [
      part('text', 0, { text: 'reply text' }),
      part('place_cards', 1, {
        items: pharmacyResults(NOW),
        searchedRadiusKm: 1,
      }),
      part('notice', 2, { noticeKey: 'medicineUnknown', level: 'warning' }),
    ]
    const { getByTestId, getByText, toJSON } = render(parts)
    expect(getByTestId('medicine-note')).toBeTruthy()
    expect(getByText(ai.notice.medicineUnknown)).toBeTruthy()
    const json = JSON.stringify(toJSON())
    expect(json.indexOf('medicine-note')).toBeLessThan(
      json.indexOf('reply text'),
    )
    expect(json.indexOf('reply text')).toBeLessThan(
      json.indexOf(pharmacyResults(NOW)[0]?.name ?? ''),
    )
  })

  it('does not show confidence pills on cards when the note is present', () => {
    const parts = [
      part('notice', 0, { noticeKey: 'medicineUnknown', level: 'warning' }),
      part('place_cards', 1, { items: paperResults(NOW), searchedRadiusKm: 1 }),
    ]
    expect(render(parts).queryByText(ai.confidence.high)).toBeNull()
  })
})
