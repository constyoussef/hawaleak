import { Linking } from 'react-native'
import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { MenuScreen } from '../MenuScreen'
import { restaurant } from './fixtures'

const mockUsePlace = jest.fn()
const mockBack = jest.fn()

jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, push: jest.fn() }) }))
jest.mock('@expo/vector-icons', () => ({ Ionicons: Object.assign(() => null, { glyphMap: {} }) }))
jest.mock('@/hooks/usePlaces', () => ({ usePlace: () => mockUsePlace() }))
jest.mock('@/lib/contact', () => ({ callPlace: jest.fn(), whatsappPlace: jest.fn() }))

const loaded = (over: Record<string, unknown>) =>
  mockUsePlace.mockReturnValue({
    data: restaurant(over),
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  })

beforeEach(() => jest.clearAllMocks())

describe('menu screen', () => {
  it('top bar: back, the title and "<name> · <status>"', () => {
    loaded({ menuUrl: 'https://x.test/m.jpg' })
    renderUi(<MenuScreen id="r1" />)
    expect(screen.getByText('المنيو')).toBeTruthy()
    expect(screen.getByText(/كشري الطيب · فاتح/)).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'رجوع' }))
    expect(mockBack).toHaveBeenCalled()
  })

  it('an image menu is shown as a photo, tap opens the zoom viewer', () => {
    loaded({ menuUrl: 'https://x.test/m.jpg' })
    renderUi(<MenuScreen id="r1" />)
    expect(screen.getByTestId('menu-photo')).toBeTruthy()
    expect(screen.queryByTestId('menu-link')).toBeNull()
    expect(screen.queryByTestId('menu-viewer')).toBeNull()
    fireEvent.press(screen.getByTestId('menu-photo'))
    expect(screen.getByTestId('menu-viewer')).toBeTruthy()
  })

  it('a link menu shows a button that opens the link', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    loaded({ menuUrl: 'https://facebook.com/menu' })
    renderUi(<MenuScreen id="r1" />)
    expect(screen.queryByTestId('menu-photo')).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: 'افتح المنيو' }))
    expect(open).toHaveBeenCalledWith('https://facebook.com/menu')
  })

  it('bottom bar: call and WhatsApp use the tracked helpers', () => {
    loaded({ menuUrl: 'https://x.test/m.jpg', phone: '0100', whatsapp: '0111' })
    renderUi(<MenuScreen id="r1" />)
    fireEvent.press(screen.getByRole('button', { name: /^اتصال بـ/ }))
    expect(callPlace).toHaveBeenCalledWith('0100', 'r1')
    fireEvent.press(screen.getByRole('button', { name: 'واتساب' }))
    expect(whatsappPlace).toHaveBeenCalledWith('0111', 'r1')
  })

  it('without a phone or WhatsApp there is no bottom bar; with only a phone, WhatsApp falls back to it', () => {
    loaded({ menuUrl: 'https://x.test/m.jpg' })
    const { unmount } = renderUi(<MenuScreen id="r1" />)
    expect(screen.queryByTestId('menu-bottom-bar')).toBeNull()
    unmount()
    loaded({ menuUrl: 'https://x.test/m.jpg', phone: '0100' })
    renderUi(<MenuScreen id="r1" />)
    fireEvent.press(screen.getByRole('button', { name: 'واتساب' }))
    expect(whatsappPlace).toHaveBeenCalledWith('0100', 'r1')
  })

  it('no menu: says so, never invents one', () => {
    loaded({})
    renderUi(<MenuScreen id="r1" />)
    expect(screen.getByText('مفيش منيو متاح')).toBeTruthy()
  })
})
