import { fireEvent, screen } from '@testing-library/react-native'
import type { AttributeDefinition, Category, PublicPlace } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { BUILTIN_CATEGORIES } from '@/lib/categories'
import { trackEvent } from '@/lib/usage'
import { BarbershopWorld } from '../barbershop/BarbershopWorld'
import { CafeWorld } from '../cafe/CafeWorld'
import { GymWorld } from '../gym/GymWorld'
import { BarbershopProfile, CafeProfile, GymProfile } from '../profile/openings'
import { tintFrom } from '../shared/tint'

const mockBrowse = jest.fn()
const mockArea: { data: { nameAr: string; categories: { slug: string; count: number }[] } } = {
  data: { nameAr: 'فاقوس', categories: ['cafe', 'barbershop', 'gym'].map((slug) => ({ slug, count: 2 })) },
}

jest.mock('react-native-reanimated', () =>
  require('@/components/restaurants/__tests__/reanimatedMock').reanimatedMock(),
)
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  Stack: { Screen: () => null },
  useIsFocused: () => true,
}))
jest.mock('@expo/vector-icons', () => ({ Ionicons: Object.assign(() => null, { glyphMap: {} }) }))
jest.mock('@/hooks/useArea', () => ({ useArea: () => mockArea }))
jest.mock('@/hooks/useBrowse', () => ({
  ...jest.requireActual('@/hooks/useBrowse'),
  useBrowse: (...a: unknown[]) => mockBrowse(...a),
}))
jest.mock('@/hooks/usePlaceActions', () => ({ useSavePlace: () => ({ mutate: jest.fn() }) }))
jest.mock('@/hooks/useClaims', () => ({ useOnlineClaims: () => false }))
jest.mock('@/lib/usage', () => ({ trackEvent: jest.fn() }))
jest.mock('@/hooks/useCategories', () => ({
  useCategories: () => jest.requireActual('@/lib/categories').BUILTIN_CATEGORIES,
}))

const cat = (slug: string) => BUILTIN_CATEGORIES.find((c) => c.slug === slug) as Category
const cafe = cat('cafe')
const shop = cat('barbershop')
const gym = cat('gym')
const noFilter = (c: Category, keys: string[]): Category => ({
  ...c,
  attributes: c.attributes.map((d: AttributeDefinition) => (keys.includes(d.key) ? { ...d, filterable: false } : d)),
})

const place = (category: Category, attributes: Record<string, unknown>, over: Partial<PublicPlace> = {}) =>
  ({
    id: 'p1',
    name: 'مكان',
    nameAr: 'مكان تجربة',
    categoryId: category.id,
    category,
    attributes,
    phone: '0100',
    whatsapp: null,
    coverImage: null,
    images: [],
    hours: [],
    isOpen24Hours: false,
    hasDelivery: false,
    openStatus: { openNow: true, closesAt: null },
    distanceKm: 0.4,
    updatedAt: new Date().toISOString(),
    ...over,
  }) as unknown as PublicPlace

const result = (items: PublicPlace[]) => ({
  data: { pages: [{ items, total: items.length, usedLocation: true }] },
  isPending: false,
  isError: false,
  isRefetching: false,
  isFetchingNextPage: false,
  hasNextPage: false,
  refetch: jest.fn(),
  fetchNextPage: jest.fn(),
})
const lastParams = () => mockBrowse.mock.calls[mockBrowse.mock.calls.length - 1][0]
const tint = tintFrom('#8B5E3C', 'light')

beforeEach(() => {
  jest.clearAllMocks()
  mockBrowse.mockReturnValue(result([]))
})

describe('cafe world', () => {
  it('mood choices come from the filterable fields and filter; a non-filterable one is not offered', () => {
    const first = renderUi(<CafeWorld category={cafe} />)
    expect(screen.getByRole('header', { name: 'عايز تقعد فين؟' })).toBeTruthy()
    const wifi = cafe.attributes.find((d) => d.key === 'freeWifi')!.labelAr
    fireEvent.press(screen.getByLabelText(wifi))
    expect(lastParams().attrs).toEqual({ freeWifi: 'true' })
    first.unmount()
    renderUi(<CafeWorld category={noFilter(cafe, ['freeWifi', 'goodForWork'])} />)
    expect(screen.queryAllByLabelText(wifi)).toHaveLength(0)
  })

  it('a place without a photo gets the calm panel; the noise meter uses the option words', () => {
    mockBrowse.mockReturnValue(result([place(cafe, { noiseLevel: 'quiet', orderPrice: 'under100', chargingSpots: true })]))
    renderUi(<CafeWorld category={cafe} />)
    expect(screen.getByTestId('cafe-fallback')).toBeTruthy()
    const label = cafe.attributes.find((d) => d.key === 'noiseLevel')!.options.find((o) => o.value === 'quiet')!.labelAr
    expect(screen.getByLabelText(`الضوضاء: ${label}`)).toBeTruthy()
  })
})

describe('barbershop world', () => {
  it('who: the segments are the options of barbershopType; picking one filters', () => {
    renderUi(<BarbershopWorld category={shop} />)
    const men = shop.attributes.find((d) => d.key === 'barbershopType')!.options.find((o) => o.value === 'men')!.labelAr
    fireEvent.press(screen.getByText(men))
    expect(lastParams().attrs).toEqual({ barbershopType: 'men' })
    fireEvent.press(screen.getByText('الكل'))
    expect(lastParams().attrs).toEqual({})
  })

  it('what: services are chips from the field; cards lead with the wait', () => {
    mockBrowse.mockReturnValue(result([place(shop, { waitTime: 'under15', walkIn: true, chairCount: '4' })]))
    renderUi(<BarbershopWorld category={shop} />)
    const svc = shop.attributes.find((d) => d.key === 'services')!.options[0]
    fireEvent.press(screen.getByText(svc.labelAr))
    expect(lastParams().attrs).toEqual({ services: svc.value })
    expect(screen.getByText('الانتظار')).toBeTruthy()
    expect(screen.getByLabelText(/4 كراسي/)).toBeTruthy()
  })

  it('hides who and services when the admin made them not filterable', () => {
    renderUi(<BarbershopWorld category={noFilter(shop, ['barbershopType', 'services'])} />)
    expect(screen.queryByText('لمين؟')).toBeNull()
    expect(screen.queryByText('عايز إيه؟')).toBeNull()
  })
})

describe('gym world', () => {
  it('is always dark (its own frame) and "ladies only" is one tap', () => {
    renderUi(<GymWorld category={gym} />)
    expect(screen.getByTestId('gym-screen')).toBeTruthy()
    fireEvent.press(screen.getByLabelText(gym.attributes.find((d) => d.key === 'gymType')!.options.find((o) => o.value === 'ladies')!.labelAr))
    expect(lastParams().attrs).toEqual({ gymType: 'ladies' })
  })

  it('the activity grid is the options of activities (one filter at a time)', () => {
    renderUi(<GymWorld category={gym} />)
    const first = gym.attributes.find((d) => d.key === 'activities')!.options[0]
    fireEvent.press(screen.getByLabelText(first.labelAr))
    expect(lastParams().attrs).toEqual({ activities: first.value })
  })

  it('a card shows only the facilities the gym really has', () => {
    mockBrowse.mockReturnValue(result([place(gym, { pool: true, sauna: false, parking: true, monthlyPrice: 'under500' })]))
    renderUi(<GymWorld category={gym} />)
    const get = (k: string) => gym.attributes.find((d) => d.key === k)!.labelAr
    expect(screen.getAllByLabelText(get('pool')).length).toBeGreaterThan(0)
    expect(screen.queryAllByLabelText(get('sauna'))).toHaveLength(0)
  })
})

describe('profiles: one world-specific opening on the shared shell', () => {
  it('cafe: the noise meter and moods; one PLACE_VIEW', () => {
    renderUi(<CafeProfile place={place(cafe, { noiseLevel: 'loud', freeWifi: true })} tint={tint} />)
    expect(screen.getByLabelText(/الضوضاء/)).toBeTruthy()
    expect(screen.getByText(cafe.attributes.find((d) => d.key === 'freeWifi')!.labelAr)).toBeTruthy()
    expect(trackEvent).toHaveBeenCalledTimes(1)
  })

  it('barbershop: wait first, services listed', () => {
    renderUi(<BarbershopProfile place={place(shop, { waitTime: 'none', services: ['haircut'] })} tint={tint} />)
    expect(screen.getByText('الانتظار')).toBeTruthy()
    expect(screen.getByText('الخدمات')).toBeTruthy()
  })

  it('gym: lists facilities that are true and nothing else', () => {
    renderUi(<GymProfile place={place(gym, { pool: true, sauna: false })} tint={tint} />)
    expect(screen.getByLabelText(gym.attributes.find((d) => d.key === 'pool')!.labelAr)).toBeTruthy()
    expect(screen.queryByLabelText(gym.attributes.find((d) => d.key === 'sauna')!.labelAr)).toBeNull()
  })
})

describe('status colours never throw for an unexpected tone', () => {
  it('statusColor falls back to grey, and StatusText renders an odd status', () => {
    const { statusColor, StatusText } = jest.requireActual('../shared/StatusText')
    expect(statusColor('somethingNew')).toBe('closed')
    expect(statusColor(undefined as unknown as string)).toBe('closed')
    renderUi(<StatusText status={{ openNow: undefined } as never} />)
  })

  it('a 24-hour pharmacy shows "24 ساعة" once', () => {
    const { PharmacyProfile } = jest.requireActual('../profile/openings')
    const ph = BUILTIN_CATEGORIES.find((c) => c.slug === 'pharmacy') as Category
    renderUi(<PharmacyProfile place={place(ph, {}, { isOpen24Hours: true })} tint={tint} />)
    expect(screen.getAllByText('24 ساعة')).toHaveLength(1)
  })
})
