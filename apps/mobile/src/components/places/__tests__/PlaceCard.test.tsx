import { fireEvent, screen, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { PlaceType, type PublicPlace } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { callPlace } from '@/lib/contact'
import { PlaceCard } from '../PlaceCard'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/lib/contact', () => ({ callPlace: jest.fn() }))

const place = (over: Partial<PublicPlace> = {}): PublicPlace =>
  ({
    id: 'p1',
    type: PlaceType.PHARMACY,
    name: 'Pharmacy',
    nameAr: 'صيدلية النور',
    phone: '01012345678',
    district: 'فاقوس',
    isOpen24Hours: true,
    hasDelivery: false,
    distanceKm: 0.4,
    openStatus: { openNow: true },
    ...over,
  }) as unknown as PublicPlace

describe('PlaceCard', () => {
  beforeEach(() => jest.clearAllMocks())

  it('open place: pill is open, row is not dimmed, shows the distance numeral and the attribute', () => {
    renderUi(<PlaceCard place={place()} />)
    expect(screen.getByTestId('status-pill-open')).toBeTruthy()
    expect(screen.getByLabelText('400 م')).toBeTruthy()
    expect(screen.getByText('24 ساعة')).toBeTruthy()
    const style = StyleSheet.flatten(
      screen.getByRole('button', { name: 'صيدلية النور' }).props.style,
    )
    expect(style.opacity).toBeUndefined()
  })

  it('distance renders in the title line, not in the trailing slot', () => {
    renderUi(<PlaceCard place={place()} />)
    const titleEnd = screen.getByTestId('list-title-end')
    expect(within(titleEnd).getByLabelText('400 م')).toBeTruthy()
    expect(screen.getAllByLabelText('400 م')).toHaveLength(1)
  })

  it('no distance: no title-line end', () => {
    renderUi(<PlaceCard place={place({ distanceKm: undefined })} />)
    expect(screen.queryByTestId('list-title-end')).toBeNull()
  })

  it('closed place: closed pill and a dimmed row', () => {
    renderUi(
      <PlaceCard
        place={place({
          openStatus: { openNow: false },
        })}
      />,
    )
    expect(screen.getByTestId('status-pill-closed')).toBeTruthy()
    const style = StyleSheet.flatten(
      screen.getByRole('button', { name: 'صيدلية النور' }).props.style,
    )
    expect(style.opacity).toBe(0.6)
  })

  it('call button has a label and dials the phone without opening the place', () => {
    renderUi(<PlaceCard place={place()} />)
    fireEvent.press(screen.getByLabelText('اتصال بـ صيدلية النور'))
    expect(callPlace).toHaveBeenCalledWith('01012345678', 'p1')
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('no phone: no call button', () => {
    renderUi(<PlaceCard place={place({ phone: null })} />)
    expect(screen.queryByLabelText('اتصال بـ صيدلية النور')).toBeNull()
  })

  it('pressing the row opens the place profile', () => {
    renderUi(<PlaceCard place={place()} />)
    fireEvent.press(screen.getByRole('button', { name: 'صيدلية النور' }))
    expect(mockPush).toHaveBeenCalledWith('/place/p1')
  })
})
