import { fireEvent, screen } from '@testing-library/react-native'
import type { PublicPlace } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ProfileShell } from '@/components/worlds/profile/ProfileShell'
import { BUILTIN_CATEGORIES } from '@/lib/categories'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import { PlaceActionRow } from '../PlaceActionRow'
import { shareText } from '../PlaceHeader'
import { supportedActions } from '../placeActions'

jest.mock('react-native-reanimated', () =>
  require('@/components/restaurants/__tests__/reanimatedMock').reanimatedMock(),
)
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }) }))
jest.mock('@expo/vector-icons', () => ({ Ionicons: Object.assign(() => null, { glyphMap: {} }) }))
jest.mock('@/hooks/usePlaceActions', () => ({ useSavePlace: () => ({ mutate: jest.fn() }) }))
jest.mock('@/components/owner/ClaimThisPlace', () => ({ ClaimThisPlace: () => null }))
jest.mock('@/lib/usage', () => ({ trackEvent: jest.fn() }))
jest.mock('@/lib/directions', () => ({ openDirections: jest.fn() }))
jest.mock('@/lib/contact', () => ({ callPlace: jest.fn(), whatsappPlace: jest.fn() }))

const tint = { fg: '#0F766E', soft: '#DDF0EE', solid: '#0F766E', onSolid: '#FFFFFF' }

function place(over: Partial<PublicPlace> = {}): PublicPlace {
  const category = BUILTIN_CATEGORIES.find((c) => c.slug === 'cafe')!
  return {
    id: 'p1',
    categoryId: category.id,
    category,
    attributes: {},
    name: 'Cafe',
    nameAr: 'قهوة النيل',
    lat: 30,
    lng: 31,
    address: null,
    addressAr: null,
    district: 'فاقوس',
    coverImage: null,
    images: [],
    phone: null,
    whatsapp: null,
    updatedAt: new Date().toISOString(),
    openStatus: null,
    hours: [],
    hoursExceptions: [],
    hasDelivery: false,
    isOpen24Hours: false,
    ...over,
  } as unknown as PublicPlace
}

describe('supportedActions', () => {
  it('call, WhatsApp (falls back to the phone) and directions when the place has a phone', () => {
    expect(supportedActions({ phone: '0100', whatsapp: null, lat: 1, lng: 2 })).toEqual(['call', 'whatsapp', 'directions'])
  })
  it('WhatsApp only (no phone): it leads', () => {
    expect(supportedActions({ phone: null, whatsapp: '0100', lat: 1, lng: 2 })).toEqual(['whatsapp', 'directions'])
  })
  it('no phone and no WhatsApp: directions only', () => {
    expect(supportedActions({ phone: null, whatsapp: null, lat: 1, lng: 2 })).toEqual(['directions'])
  })
  it('no point on the map: no directions', () => {
    expect(supportedActions({ phone: '0100', whatsapp: null, lat: NaN, lng: NaN })).toEqual(['call', 'whatsapp'])
  })
})

describe('PlaceActionRow', () => {
  beforeEach(() => jest.clearAllMocks())

  it('shows the three actions and fires the tracked helpers with the place id', () => {
    renderUi(<PlaceActionRow place={place({ phone: '0100' })} />)
    fireEvent.press(screen.getByRole('button', { name: /^اتصال بـ/ }))
    fireEvent.press(screen.getByText('واتساب'))
    fireEvent.press(screen.getByText('الاتجاهات'))
    expect(callPlace).toHaveBeenCalledWith('0100', 'p1')
    expect(whatsappPlace).toHaveBeenCalledWith('0100', 'p1')
    expect(openDirections).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }))
  })

  it('WhatsApp uses its own number when the place has one', () => {
    renderUi(<PlaceActionRow place={place({ phone: '0100', whatsapp: '0122' })} />)
    fireEvent.press(screen.getByText('واتساب'))
    expect(whatsappPlace).toHaveBeenCalledWith('0122', 'p1')
  })

  it('without a phone: no call button, no WhatsApp; directions stays', () => {
    renderUi(<PlaceActionRow place={place()} />)
    expect(screen.queryByText('اتصل')).toBeNull()
    expect(screen.queryByText('واتساب')).toBeNull()
    expect(screen.getByText('الاتجاهات')).toBeTruthy()
  })
})

describe('shareText', () => {
  it('is the name and the address, nothing else', () => {
    expect(shareText({ name: 'Cafe', nameAr: 'قهوة النيل', addressAr: 'شارع النصر', address: null })).toBe('قهوة النيل\nشارع النصر')
    expect(shareText({ name: 'Cafe', nameAr: null, addressAr: null, address: null })).toBe('Cafe')
  })
})

describe('ProfileShell header', () => {
  it('without a photo: a plain top row and a category tile, no cover', () => {
    renderUi(<ProfileShell place={place()} tint={tint} />)
    expect(screen.getByTestId('place-top-row')).toBeTruthy()
    expect(screen.getByTestId('place-category-tile')).toBeTruthy()
    expect(screen.queryByTestId('place-cover-photo')).toBeNull()
    expect(screen.getByRole('button', { name: 'رجوع' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'مشاركة' }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'حفظ' }).length).toBeGreaterThan(0)
  })

  it('with a photo: the short cover, no tile', () => {
    renderUi(<ProfileShell place={place({ coverImage: 'https://x.test/a.jpg' })} tint={tint} />)
    expect(screen.getByTestId('place-cover-photo')).toBeTruthy()
    expect(screen.queryByTestId('place-category-tile')).toBeNull()
    expect(screen.queryByTestId('place-top-row')).toBeNull()
  })

  it('shows "category · sub-type · district" over the name', () => {
    renderUi(<ProfileShell place={place()} tint={tint} subtype="كافيه عائلي" />)
    expect(screen.getByText('كافيه · كافيه عائلي · فاقوس')).toBeTruthy()
    expect(screen.getByText('قهوة النيل')).toBeTruthy()
  })

  it('the one status line: open, until when and the distance only when known', () => {
    const closesAt = new Date(Date.now() + 5 * 3_600_000).toISOString()
    const open = place({ openStatus: { openNow: true, closesAt, opensAt: null } as never })
    const { unmount } = renderUi(<ProfileShell place={{ ...open, distanceKm: 0.4 } as PublicPlace} tint={tint} />)
    expect(screen.getByText('فاتح دلوقتي')).toBeTruthy()
    expect(screen.getByText('400 م')).toBeTruthy()
    unmount()
    renderUi(<ProfileShell place={open} tint={tint} />)
    expect(screen.getByText('فاتح دلوقتي')).toBeTruthy()
    expect(screen.queryByText('400 م')).toBeNull()
  })

  it('details: hides empty groups, shows only what is given', () => {
    const { unmount } = renderUi(<ProfileShell place={place()} tint={tint} details={[{ key: 'a', items: [] }]} />)
    expect(screen.queryByTestId('place-details')).toBeNull()
    unmount()
    renderUi(
      <ProfileShell
        place={place()}
        tint={tint}
        details={[{ key: 'a', title: 'الخدمات', items: [{ key: 'w', icon: 'wifi-outline', label: 'واي فاي' }] }]}
      />,
    )
    expect(screen.getByText('التفاصيل')).toBeTruthy()
    expect(screen.getByText('واي فاي')).toBeTruthy()
  })

  it('the place section shows the phone as a call row and the address as a directions row', () => {
    renderUi(<ProfileShell place={place({ phone: '0100', addressAr: 'شارع النصر' })} tint={tint} />)
    fireEvent.press(screen.getByLabelText('اتصال بالرقم 0100'))
    expect(callPlace).toHaveBeenCalledWith('0100', 'p1')
    fireEvent.press(screen.getByLabelText('الاتجاهات إلى شارع النصر'))
    expect(openDirections).toHaveBeenCalled()
  })
})
