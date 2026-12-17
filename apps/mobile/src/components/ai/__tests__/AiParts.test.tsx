import { fireEvent } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ai } from '@/i18n/ai'
import type { PlaceCardItem, UnknownPart, UserPart } from '@/lib/ai/types'
import { AiMessage } from '../AiMessage'

/** Every part type the backend sends, in the exact wire shape (every key present, `null` when empty). */
let n = 0
const part = (
  type: string,
  ordinal: number,
  payload: object,
  extra: Partial<UnknownPart> = {},
) =>
  ({
    partId: `p${++n}`,
    messageId: 'm',
    ordinal,
    type,
    schemaVersion: 1,
    payload,
    createdAt: '',
    ...extra,
  }) as unknown as UserPart

const card = (
  placeId: string,
  over: Partial<PlaceCardItem> = {},
): PlaceCardItem => ({
  placeId,
  name: `Place ${placeId}`,
  nameAr: `مكان ${placeId}`,
  categorySlug: 'pharmacy',
  lat: 30.7,
  lng: 31.7,
  distanceKm: 1.2,
  distanceKind: 'straight_line',
  openNow: true,
  closesAt: null,
  opensAt: null,
  phone: '01000000000',
  whatsapp: null,
  matchReason: 'category',
  matchedOffering: null,
  availability: 'unknown',
  availabilityCheckedAt: null,
  confidence: 'high',
  ...over,
})

const noop = () => undefined
function render(
  parts: Array<UserPart | UnknownPart>,
  props: Partial<React.ComponentProps<typeof AiMessage>> = {},
) {
  return renderUi(
    <AiMessage
      role="assistant"
      parts={parts}
      active
      onSelectPlace={noop}
      onAction={noop}
      onChoose={noop}
      {...props}
    />,
  )
}

describe('part renderers (real backend shapes)', () => {
  it('text', () => {
    const { getByLabelText } = render([
      part('text', 0, { text: 'دي أماكن ممكن تفيدك.' }),
    ])
    expect(getByLabelText('دي أماكن ممكن تفيدك.')).toBeTruthy()
  })

  it('status', () => {
    const { getByText } = render([
      part('status', 0, {
        statusKey: 'ai.status.searching',
        params: undefined,
      }),
    ])
    expect(getByText(ai.status.searching)).toBeTruthy()
  })

  it('place_cards: name, distance, open status and the never-a-yes availability line; selecting a card reports its id', () => {
    const onSelectPlace = jest.fn()
    const { getByText, getAllByText } = render(
      [
        part('place_cards', 0, {
          items: [card('a'), card('b', { openNow: false })],
          headingKey: null,
          searchedRadiusKm: 3,
        }),
      ],
      { onSelectPlace },
    )
    expect(getByText('مكان a')).toBeTruthy()
    expect(getAllByText(ai.availability.unknown)).toHaveLength(2)
    expect(getAllByText(ai.distance.about({ km: '1.2' }))).toHaveLength(2)
    fireEvent.press(getByText('مكان b'))
    expect(onSelectPlace).toHaveBeenCalledWith('b')
  })

  it('place_cards: an unknown category slug still renders a card (neutral icon, no name)', () => {
    const { getByText } = render([
      part('place_cards', 0, {
        items: [card('z', { categorySlug: 'brand-new' })],
        headingKey: null,
        searchedRadiusKm: null,
      }),
    ])
    expect(getByText('مكان z')).toBeTruthy()
  })

  it('map: the ranked list of pins that have a card (no Mapbox in tests); a pin without a card is dropped', () => {
    const { getByText, queryByText } = render([
      part('place_cards', 0, {
        items: [card('a'), card('b')],
        headingKey: null,
        searchedRadiusKm: 3,
      }),
      part('map', 1, {
        pins: [
          { placeId: 'a', lat: 1, lng: 1, rank: 1 },
          { placeId: 'ghost', lat: 1, lng: 1, rank: 2 },
        ],
        bounds: null,
        showUserLocation: true,
      }),
    ])
    expect(getByText(ai.view.map)).toBeTruthy() // the list/map switch of the results block
    expect(queryByText('ghost')).toBeNull()
  })

  it('action_proposal: runs the tapped action with its place; an action for a place with no card is not shown', () => {
    const onAction = jest.fn()
    const { getByText, queryByText } = render(
      [
        part('place_cards', 0, {
          items: [card('a')],
          headingKey: null,
          searchedRadiusKm: 3,
        }),
        part('action_proposal', 1, {
          items: [
            { action: 'call', placeId: 'a', labelKey: 'ai.action.call' },
            {
              action: 'directions',
              placeId: 'a',
              labelKey: 'ai.action.directions',
            },
            {
              action: 'whatsapp',
              placeId: 'ghost',
              labelKey: 'ai.action.whatsapp',
            },
          ],
        }),
      ],
      { onAction },
    )
    fireEvent.press(getByText(ai.action.call))
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'call', placeId: 'a' }),
      expect.objectContaining({ placeId: 'a' }),
    )
    expect(queryByText(ai.action.whatsapp)).toBeNull()
  })

  it('clarification asking for a location: the question and both options; each reports its id', () => {
    const onChoose = jest.fn()
    const { getByText } = render(
      [
        part('text', 0, { text: 'إنت فين؟ شارك موقعك أو اختار منطقة.' }),
        part('clarification', 1, {
          askFor: 'location',
          questionKey: 'ai.clarify.whereAreYou',
          text: null,
          allowFreeText: false,
          options: [
            {
              id: 'use_location',
              labelKey: 'ai.clarify.useMyLocation',
              label: null,
            },
            { id: 'pick_area', labelKey: 'ai.clarify.pickArea', label: null },
          ],
        }),
      ],
      { onChoose },
    )
    expect(getByText(ai.clarify.whereAreYou)).toBeTruthy()
    fireEvent.press(getByText(ai.clarify.useMyLocation))
    fireEvent.press(getByText(ai.clarify.pickArea))
    expect(onChoose.mock.calls.map(([o]) => o.id)).toEqual([
      'use_location',
      'pick_area',
    ])
  })

  it('clarification: options are quiet once the conversation has moved on', () => {
    const onChoose = jest.fn()
    const { getByText } = render(
      [
        part('clarification', 0, {
          askFor: 'item',
          questionKey: 'ai.clarify.whichNeed',
          text: null,
          allowFreeText: true,
          options: [{ id: 'x', labelKey: null, label: 'بنادول' }],
        }),
      ],
      { onChoose, active: false },
    )
    fireEvent.press(getByText('بنادول'))
    expect(onChoose).not.toHaveBeenCalled()
  })

  it.each([
    ['medicineUnknown', null, ai.notice.medicineUnknown],
    ['availabilityUnknown', null, ai.notice.availabilityUnknown],
    ['partialResults', null, ai.notice.partialResults],
    [
      'radiusWidened',
      { radiusKm: 5 },
      ai.notice.radiusWidened({ radiusKm: 5 }),
    ],
    ['hoursUnknown', null, ai.notice.hoursUnknown],
    [
      'nothingFound',
      { radiusKm: 10 },
      ai.notice.nothingFound({ radiusKm: 10 }),
    ],
    ['resultsOutsideArea', null, ai.notice.resultsOutsideArea],
    ['categoryNotAvailable', null, ai.notice.categoryNotAvailable],
    ['locationApproximate', null, ai.notice.locationApproximate],
  ])('notice %s', (noticeKey, params, words) => {
    const { getByText } = render([
      part('notice', 0, {
        noticeKey,
        level: noticeKey === 'medicineUnknown' ? 'warning' : 'info',
        params,
      }),
    ])
    expect(getByText(words)).toBeTruthy()
  })

  it('notice with a missing param shows the variant without the number, never {radiusKm}', () => {
    const { getByText, queryByText } = render([
      part('notice', 0, { noticeKey: 'nothingFound', level: 'info', params: null }),
    ])
    expect(getByText(ai.notice.nothingFoundPlain)).toBeTruthy()
    expect(queryByText(/\{/)).toBeNull()
  })

  it('conversational text: the answer and its suggestion chips; a tap sends that text', () => {
    const onSuggest = jest.fn()
    const { getByText, getByLabelText } = render(
      [
        part('text', 0, {
          text: 'أنا مساعد حواليك.',
          suggestions: ['عايز ورق وقلم', 'صيدلية فاتحة قريبة مني', 'أقرب مكتبة ليا'],
        }),
      ],
      { onSuggest },
    )
    expect(getByLabelText('أنا مساعد حواليك.')).toBeTruthy()
    fireEvent.press(getByText('صيدلية فاتحة قريبة مني'))
    expect(onSuggest).toHaveBeenCalledWith('صيدلية فاتحة قريبة مني')
  })

  it('a text part without suggestions renders no chips', () => {
    const { queryByTestId } = render([part('text', 0, { text: 'دي أماكن.' })])
    expect(queryByTestId('ai-suggestions')).toBeNull()
  })

  it('error: the words of its key, retry only when retryable', () => {
    const onRetry = jest.fn()
    const retryable = render(
      [
        part('error', 0, {
          errorKey: 'ai.error.providerDown',
          retryable: true,
        }),
      ],
      { onRetry },
    )
    expect(retryable.getByText(ai.error.providerDown)).toBeTruthy()
    fireEvent.press(retryable.getByText(ai.retry))
    expect(onRetry).toHaveBeenCalledTimes(1)

    const final = render(
      [
        part('error', 0, {
          errorKey: 'ai.error.limitReached',
          retryable: false,
        }),
      ],
      { onRetry },
    )
    fireEvent.press(final.getByText(ai.retry))
    expect(onRetry).toHaveBeenCalledTimes(1) // a non-retryable error never retries
  })

  it('a part type or version this build does not know shows the update notice and keeps its siblings', () => {
    const { getByLabelText, getAllByText } = render([
      part('text', 0, { text: 'hello' }),
      part('product_cards', 1, { items: [] }),
      part('text', 2, { text: 'future' }, { schemaVersion: 2 }),
    ])
    expect(getByLabelText('hello')).toBeTruthy()
    expect(getAllByText(ai.part.unsupported)).toHaveLength(2)
  })
})
