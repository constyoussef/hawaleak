import { Linking } from 'react-native'
import { fireEvent } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ai } from '@/i18n/ai'
import { api } from '@/lib/api'
import { runClientAction } from '@/lib/ai/actions'
import { card, part, proposal } from '@/lib/ai/__tests__/cards'
import type { ActionProposalItem, PlaceCardItem } from '@/lib/ai/types'
import { queuedUsage, resetUsageForTests } from '@/lib/usage'
import { useSavedStore } from '@/store/useSavedStore'
import { AiMessage } from '../AiMessage'

const mockHasMap = jest.fn(() => false)
jest.mock('@/lib/mapbox', () => ({
  loadMapbox: () => (mockHasMap() ? {} : null),
  MAP_STYLE: { light: '', dark: '' },
}))
jest.mock('@/components/map/PlacesMap', () => {
  const React = require('react')
  const { Text, View } = require('react-native')
  return {
    PlacesMap: (props: { places: { id: string }[] }) =>
      React.createElement(
        View,
        { testID: 'places-map' },
        ...props.places.map((p) =>
          React.createElement(Text, { key: p.id, testID: `pin-${p.id}` }, p.id),
        ),
      ),
  }
})

const ctx = { push: jest.fn(), notify: jest.fn(), savedNote: ai.action.savedNote }
const run = (item: ActionProposalItem, place: PlaceCardItem) => runClientAction(item, place, ctx)

const a = card('a', { whatsapp: '01111111111', name: 'Alpha' })
const b = card('b', { name: 'Bravo', openNow: false, distanceKm: 2, categorySlug: 'grocery' })
const c = card('c', { name: 'Charlie', openNow: true, distanceKm: 4, categorySlug: 'grocery' })

function render(
  parts: ReturnType<typeof part>[],
  props: Partial<React.ComponentProps<typeof AiMessage>> = {},
) {
  return renderUi(
    <AiMessage
      role="assistant"
      parts={parts}
      active
      onSelectPlace={() => {}}
      onAction={run}
      onChoose={() => {}}
      {...props}
    />,
  )
}
const cardsPart = (items: PlaceCardItem[], map = false) => [
  part('place_cards', 0, { items, headingKey: null, searchedRadiusKm: 3 }),
  ...(map
    ? [
        part('map', 1, {
          pins: items.map((i, k) => ({ placeId: i.placeId, lat: 1, lng: 1, rank: k + 1 })),
          bounds: null,
          showUserLocation: false,
        }),
      ]
    : []),
]

describe('card actions (one per action, device only)', () => {
  const open = jest.spyOn(Linking, 'openURL')
  const post = jest.spyOn(api, 'post')
  beforeEach(() => {
    jest.clearAllMocks()
    open.mockResolvedValue(true as never)
    resetUsageForTests()
    useSavedStore.setState({ liked: {}, saved: {} })
  })
  const withActions = (...actions: string[]) =>
    render([...cardsPart([a]), part('action_proposal', 5, { items: actions.map((x) => proposal(x, 'a')) })])

  it('open_place pushes the place screen', () => {
    const { getByText } = withActions('open_place')
    fireEvent.press(getByText(ai.action.open_place))
    expect(ctx.push).toHaveBeenCalledWith('/place/a')
  })

  it('directions opens maps and records DIRECTIONS', async () => {
    const { getByText } = withActions('directions')
    fireEvent.press(getByText(ai.action.directions))
    await new Promise((r) => setImmediate(r))
    expect(open).toHaveBeenCalledTimes(1)
    expect(queuedUsage()).toEqual([{ kind: 'DIRECTIONS', placeId: 'a' }])
  })

  it('call opens the dialer and records CALL', async () => {
    const { getByText } = withActions('call')
    fireEvent.press(getByText(ai.action.call))
    await new Promise((r) => setImmediate(r))
    expect(open).toHaveBeenCalledWith('tel:01000000000')
    expect(queuedUsage()).toEqual([{ kind: 'CALL', placeId: 'a' }])
  })

  it('whatsapp opens wa.me and records WHATSAPP', async () => {
    const { getByText } = withActions('whatsapp')
    fireEvent.press(getByText(ai.action.whatsapp))
    await new Promise((r) => setImmediate(r))
    expect(open).toHaveBeenCalledWith('https://wa.me/201111111111')
    expect(queuedUsage()).toEqual([{ kind: 'WHATSAPP', placeId: 'a' }])
  })

  it('save toggles the local store, shows the saved state, notes once, and makes no request', () => {
    const { getByText } = withActions('save_place')
    fireEvent.press(getByText(ai.action.save_place))
    expect(useSavedStore.getState().saved).toEqual({ a: true })
    expect(ctx.notify).toHaveBeenCalledWith(ai.action.savedNote)
    fireEvent.press(getByText(ai.action.saved))
    expect(useSavedStore.getState().saved).toEqual({})
    expect(getByText(ai.action.save_place)).toBeTruthy()
    expect(ctx.notify).toHaveBeenCalledTimes(1)
    expect(post).not.toHaveBeenCalled()
  })

  it('never renders a proposal for a place that is not a card of the same message', () => {
    const { queryByText } = render([
      ...cardsPart([a]),
      part('action_proposal', 5, { items: [proposal('call', 'ghost'), proposal('directions', 'ghost')] }),
    ])
    expect(queryByText(ai.action.call)).toBeNull()
    expect(queryByText(ai.action.directions)).toBeNull()
  })
})

describe('workspace filters', () => {
  beforeEach(() => mockHasMap.mockReturnValue(false))
  const shown = (r: ReturnType<typeof render>, names: string[]) =>
    names.forEach((n) => expect(r.queryByText(n)).toBeTruthy())
  const hidden = (r: ReturnType<typeof render>, names: string[]) =>
    names.forEach((n) => expect(r.queryByText(n)).toBeNull())

  it('open now', () => {
    const r = render(cardsPart([a, b, c]))
    fireEvent.press(r.getByText(ai.filter.openNow))
    shown(r, ['Alpha', 'Charlie'])
    hidden(r, ['Bravo'])
    fireEvent.press(r.getByText(ai.filter.openNow))
    shown(r, ['Alpha', 'Bravo', 'Charlie'])
  })

  it('distance, and tapping the chip again is "all"', () => {
    const r = render(cardsPart([a, b, c]))
    fireEvent.press(r.getByText(ai.filter.within3))
    shown(r, ['Alpha', 'Bravo'])
    hidden(r, ['Charlie'])
    fireEvent.press(r.getByText(ai.filter.within1))
    shown(r, ['Alpha'])
    hidden(r, ['Bravo', 'Charlie'])
    fireEvent.press(r.getByText(ai.filter.within1))
    shown(r, ['Alpha', 'Bravo', 'Charlie'])
  })

  it('category chips come from the cards present', () => {
    const r = render(cardsPart([a, b, c]))
    fireEvent.press(r.getAllByText(ai.category.grocery)[0]!)
    shown(r, ['Bravo', 'Charlie'])
    hidden(r, ['Alpha'])
  })

  it('combined filters, then an empty state that clears them', () => {
    const r = render(cardsPart([a, b, c]))
    fireEvent.press(r.getByText(ai.filter.openNow))
    fireEvent.press(r.getAllByText(ai.category.grocery)[0]!)
    shown(r, ['Charlie'])
    hidden(r, ['Alpha', 'Bravo'])
    fireEvent.press(r.getByText(ai.filter.within1))
    expect(r.getByText(ai.filter.empty)).toBeTruthy()
    hidden(r, ['Alpha', 'Bravo', 'Charlie'])
    fireEvent.press(r.getByText(ai.filter.clear))
    shown(r, ['Alpha', 'Bravo', 'Charlie'])
    expect(r.queryByText(ai.filter.empty)).toBeNull()
  })

  it('no chips on an older message or for a single result', () => {
    expect(render(cardsPart([a, b]), { active: false }).queryByText(ai.filter.openNow)).toBeNull()
    expect(render(cardsPart([a])).queryByText(ai.filter.openNow)).toBeNull()
  })

  it('the map pins follow the filter', () => {
    mockHasMap.mockReturnValue(true)
    const r = render(cardsPart([a, b, c], true), { view: 'map' })
    expect(r.getAllByTestId(/^pin-/)).toHaveLength(3)
    fireEvent.press(r.getByText(ai.filter.openNow))
    expect(r.getAllByTestId(/^pin-/).map((x) => x.props.testID)).toEqual(['pin-a', 'pin-c'])
    fireEvent.press(r.getByText(ai.filter.within3))
    expect(r.getAllByTestId(/^pin-/).map((x) => x.props.testID)).toEqual(['pin-a'])
  })
})
