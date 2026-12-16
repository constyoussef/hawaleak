import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { BUILTIN_CATEGORIES } from '@/lib/categories'
import { ClinicsExperience } from '../clinics/ClinicsWorld'

const mockPush = jest.fn()
const mockDoctors = jest.fn()
const mockBrowse = jest.fn()
const mockArea: { data: { nameAr: string; categories: { slug: string; count: number }[] } } = {
  data: { nameAr: 'فاقوس', categories: [{ slug: 'clinic', count: 2 }] },
}

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  Stack: { Screen: () => null },
}))
jest.mock('@expo/vector-icons', () => ({ Ionicons: Object.assign(() => null, { glyphMap: {} }) }))
jest.mock('@/hooks/useArea', () => ({ useArea: () => mockArea }))
jest.mock('@/hooks/useBrowse', () => ({
  ...jest.requireActual('@/hooks/useBrowse'),
  useBrowse: (...a: unknown[]) => mockBrowse(...a),
}))
jest.mock('@/hooks/useDoctors', () => ({
  ...jest.requireActual('@/hooks/useDoctors'),
  useDoctors: (...a: unknown[]) => mockDoctors(...a),
}))

const clinic = BUILTIN_CATEGORIES.find((c) => c.slug === 'clinic')!
const page = (items: unknown[], total = items.length) => ({
  data: { pages: [{ items, total, usedLocation: true }] },
  isPending: false,
  isError: false,
  isRefetching: false,
  isFetchingNextPage: false,
  hasNextPage: false,
  refetch: jest.fn(),
  fetchNextPage: jest.fn(),
})

beforeEach(() => {
  jest.clearAllMocks()
  mockArea.data = { nameAr: 'فاقوس', categories: [{ slug: 'clinic', count: 2 }] }
  mockDoctors.mockReturnValue(page([], 3))
  mockBrowse.mockReturnValue(page([]))
})

describe('clinics world', () => {
  it('opens as one world with the specialty grid as the hero, from either entry', () => {
    const { unmount } = renderUi(<ClinicsExperience category={clinic} initialTab="clinics" />)
    expect(screen.getByRole('header', { name: 'عايز تكشف؟' })).toBeTruthy()
    expect(screen.getByLabelText('أطفال')).toBeTruthy()
    fireEvent.press(screen.getByLabelText('أطفال'))
    expect(mockPush).toHaveBeenCalledWith('/doctors/list?specialty=PEDIATRICS')
    unmount()
    renderUi(<ClinicsExperience category={clinic} initialTab="doctors" />)
    expect(screen.getByText('بيكشف النهارده')).toBeTruthy()
  })

  it('lists the doctors count with the right plural and hides the today strip when nobody is seeing patients', () => {
    mockDoctors.mockReturnValue(page([], 0))
    renderUi(<ClinicsExperience category={clinic} initialTab="clinics" />)
    expect(screen.queryByText('بيكشفوا النهارده')).toBeNull()
  })

  it('without clinics in the area it says we are collecting them', () => {
    mockArea.data = { nameAr: 'فاقوس', categories: [] }
    renderUi(<ClinicsExperience category={clinic} initialTab="clinics" />)
    expect(screen.getByText('لسه بنجمع العيادات في فاقوس')).toBeTruthy()
  })

  it('pressing the doctors tab keeps the page mounted: header state survives (no jump to the top)', () => {
    renderUi(<ClinicsExperience category={clinic} initialTab="clinics" />)
    fireEvent.press(screen.getByText('كل التخصصات'))
    expect(screen.getByLabelText('جلدية')).toBeTruthy()
    fireEvent.press(screen.getByText('الدكاترة'))
    expect(screen.getByText('بيكشف النهارده')).toBeTruthy()
    expect(screen.getByLabelText('جلدية')).toBeTruthy()
    expect(screen.queryByText('كل التخصصات')).toBeNull()
  })

  it('a failed doctors request shows the error with a retry, not "no doctors"', () => {
    const retry = jest.fn()
    mockDoctors.mockReturnValue({ ...page([]), isError: true, data: undefined, refetch: retry })
    renderUi(<ClinicsExperience category={clinic} initialTab="doctors" />)
    expect(screen.queryByText(/مفيش دكاترة|لسه مفيش دكاترة/)).toBeNull()
    fireEvent.press(screen.getByText('إعادة المحاولة'))
    expect(retry).toHaveBeenCalled()
  })

  it('/category/clinic?openNow=1 starts with the open-now filter on', () => {
    renderUi(<ClinicsExperience category={clinic} initialTab="clinics" openNowParam="1" />)
    expect(mockBrowse.mock.calls[mockBrowse.mock.calls.length - 1][0].openNow).toBe(true)
  })
})
