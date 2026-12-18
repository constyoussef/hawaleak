import { fireEvent, screen } from '@testing-library/react-native'
import { inLocale } from '@hawaleak/i18n/testing'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import { PlaceRow } from '../PlaceRow'

const mockPush = jest.fn()
const mockMutate = jest.fn()
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }))
jest.mock('@/hooks/useCategories', () => ({ useCategories: () => [] }))
jest.mock('@/hooks/usePlaceActions', () => ({ useSavePlace: () => ({ mutate: mockMutate }) }))
jest.mock('@/lib/contact', () => ({ callPlace: jest.fn(), whatsappPlace: jest.fn() }))
jest.mock('@/lib/directions', () => ({ openDirections: jest.fn() }))
jest.mock('@/lib/haptics', () => ({ haptics: { light: jest.fn() } }))
jest.mock('@/store/useSavedStore', () => ({
  useSavedStore: (sel: (s: { saved: Record<string, true> }) => unknown) => sel({ saved: {} }),
}))

const tint = { fg: '#0a7', soft: '#0a71', solid: '#0a7', onSolid: '#fff' }
const place = (over: Record<string, unknown> = {}) =>
  ({
    id: 'p1',
    name: 'Nile Pharmacy',
    nameAr: 'صيدلية النيل',
    phone: '01000000000',
    whatsapp: '01111111111',
    district: 'وسط البلد',
    isOpen24Hours: false,
    hasDelivery: false,
    rating: 4.5,
    openStatus: { openNow: true, closesAt: null, opensAt: null },
    category: { id: 'c1', slug: 'pharmacy', nameAr: 'صيدلية', nameEn: 'Pharmacy', icon: 'medkit', colorKey: 'teal' },
    lat: 30,
    lng: 31,
    ...over,
  }) as never

beforeEach(() => jest.clearAllMocks())

describe('PlaceRow', () => {
  it('primary is Call when there is a phone, beside Directions', () => {
    renderUi(inLocale('en', <PlaceRow place={place({ distanceKm: 0.3 })} tint={tint} />))
    expect(screen.queryByTestId('place-action-whatsapp')).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: 'Call صيدلية النيل' }))
    expect(callPlace).toHaveBeenCalledWith('01000000000', 'p1')
    expect(screen.getByRole('button', { name: 'Directions to صيدلية النيل' })).toBeTruthy()
  })

  it('primary is WhatsApp when there is only a WhatsApp number', () => {
    renderUi(inLocale('en', <PlaceRow place={place({ phone: null })} tint={tint} />))
    expect(screen.queryByTestId('place-action-call')).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: 'WhatsApp صيدلية النيل' }))
    expect(whatsappPlace).toHaveBeenCalledWith('01111111111', 'p1')
    expect(screen.getByTestId('place-action-directions')).toBeTruthy()
  })

  it('shows only a full-width Directions when there is no phone or WhatsApp', () => {
    renderUi(inLocale('en', <PlaceRow place={place({ phone: null, whatsapp: null })} tint={tint} />))
    expect(screen.queryByTestId('place-action-call')).toBeNull()
    expect(screen.queryByTestId('place-action-whatsapp')).toBeNull()
    expect(screen.getByTestId('place-action-directions')).toHaveStyle({ flex: 1 })
    fireEvent.press(screen.getByRole('button', { name: 'Directions to صيدلية النيل' }))
    expect(openDirections).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }))
  })

  it('shows the distance as a badge and never the rating', () => {
    renderUi(inLocale('ar', <PlaceRow place={place({ distanceKm: 0.3 })} tint={tint} />))
    expect(screen.queryByText(/4\.5/)).toBeNull()
    expect(screen.getByText(/300/)).toBeTruthy()
    expect(screen.getByText(/م/)).toBeTruthy()
  })

  it('has no distance badge without a distance', () => {
    renderUi(inLocale('ar', <PlaceRow place={place()} tint={tint} />))
    expect(screen.queryByText(/300/)).toBeNull()
  })

  it('does not repeat 24 hours on line 3 when the status says it', () => {
    renderUi(inLocale('en', <PlaceRow place={place({ isOpen24Hours: true })} tint={tint} />))
    expect(screen.getAllByText(/24 ساعة/)).toHaveLength(1)
  })

  it('keeps the 24 hours chip when the status does not say it', () => {
    renderUi(inLocale('en', <PlaceRow place={place({ isOpen24Hours: true, openStatus: null })} tint={tint} />))
    expect(screen.getByText(/24 ساعة/)).toBeTruthy()
  })

  it('adds the district when there is no distance', () => {
    renderUi(inLocale('en', <PlaceRow place={place()} tint={tint} extra="Pharmacy" />))
    expect(screen.getByText('Pharmacy · وسط البلد')).toBeTruthy()
  })

  it('long press opens a menu with only the supported actions; save toggles', () => {
    renderUi(inLocale('en', <PlaceRow place={place({ phone: null, whatsapp: null })} tint={tint} />))
    fireEvent(screen.getByRole('button', { name: /^صيدلية النيل/ }), 'longPress')
    expect(screen.getAllByRole('button', { name: 'Directions' })).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Call' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'WhatsApp' })).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: 'Save' }))
    expect(mockMutate).toHaveBeenCalledWith({ id: 'p1', on: true })
  })

  it('long press with a phone lists Call and WhatsApp', () => {
    renderUi(inLocale('en', <PlaceRow place={place()} tint={tint} />))
    fireEvent(screen.getByRole('button', { name: /^صيدلية النيل/ }), 'longPress')
    expect(screen.getAllByRole('button', { name: 'Call' })).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: 'WhatsApp' })).toHaveLength(1)
  })
})
