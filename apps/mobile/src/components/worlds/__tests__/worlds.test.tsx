import { fireEvent, screen } from '@testing-library/react-native'
import type { AttributeDefinition, Category, PublicPlace } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { BUILTIN_CATEGORIES } from '@/lib/categories'
import { worldFor } from '../registry'
import { GenericWorld } from '../generic/GenericWorld'
import { LabWorld } from '../lab/LabWorld'
import { MakeupWorld } from '../makeup/MakeupWorld'
import { PharmacyWorld } from '../pharmacy/PharmacyWorld'
import { SupermarketWorld } from '../supermarket/SupermarketWorld'

const mockBrowse = jest.fn()
const mockPush = jest.fn()
const mockArea: { data: { nameAr: string; categories: { slug: string; count: number }[] } } = {
  data: { nameAr: 'فاقوس', categories: [] },
}

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  Stack: { Screen: () => null },
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/hooks/useArea', () => ({ useArea: () => mockArea }))
jest.mock('@/hooks/useBrowse', () => ({
  ...jest.requireActual('@/hooks/useBrowse'),
  useBrowse: (...a: unknown[]) => mockBrowse(...a),
}))

const def = (over: Partial<AttributeDefinition> & { key: string }): AttributeDefinition => ({
  type: 'BOOL',
  labelAr: over.key,
  labelEn: over.key,
  options: [],
  unit: null,
  filterable: true,
  showOnCard: false,
  sort: 1,
  ...over,
})
const cat = (slug: string, pluralAr: string, attributes: AttributeDefinition[]): Category => ({
  ...BUILTIN_CATEGORIES[0],
  id: `cat_${slug}`,
  slug,
  nameAr: pluralAr,
  pluralAr,
  colorKey: 'cyan',
  legacyType: null,
  attributes,
})
const opt = (value: string, labelAr: string) => ({ value, labelAr, labelEn: value, keywords: [] })

const lab = cat('lab', 'معامل', [
  def({ key: 'homeVisit', labelAr: 'سحب من البيت' }),
  def({ key: 'tests', type: 'MULTI_CHOICE', labelAr: 'أنواع التحاليل', options: [opt('blood', 'تحاليل دم'), opt('sugar', 'سكر')] }),
])
const market = cat('supermarket', 'سوبر ماركت', [
  def({ key: 'sections', type: 'MULTI_CHOICE', labelAr: 'الأقسام', options: [opt('produce', 'خضار وفاكهة'), opt('newone', 'قسم جديد')] }),
])
const makeup = cat('makeup', 'محلات ميكاب', [
  def({ key: 'products', type: 'MULTI_CHOICE', labelAr: 'بيبيع إيه', options: [opt('makeup', 'ميكاب')] }),
  def({ key: 'artist', labelAr: 'ميكب أرتست' }),
  def({ key: 'tryOn', labelAr: 'تجربة قبل الشراء' }),
])
const pharmacy = BUILTIN_CATEGORIES.find((c) => c.slug === 'pharmacy')!

const place = (over: Partial<PublicPlace> = {}) =>
  ({
    id: 'p1',
    name: 'مكان',
    nameAr: 'مكان تجربة',
    attributes: {},
    phone: '0100',
    coverImage: null,
    isOpen24Hours: false,
    hasDelivery: false,
    openStatus: { openNow: true, closesAt: null },
    distanceKm: 0.4,
    category: { id: 'x', slug: 'x', nameAr: 'x', nameEn: 'x', pluralAr: 'x', pluralEn: 'x', icon: 'flask', colorKey: 'cyan', supportsDoctors: false },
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

beforeEach(() => {
  jest.clearAllMocks()
  mockArea.data = {
    nameAr: 'فاقوس',
    categories: ['lab', 'supermarket', 'makeup', 'pharmacy'].map((slug) => ({ slug, count: 2 })),
  }
  mockBrowse.mockReturnValue(result([place()]))
})

describe('registry', () => {
  it('maps built-in and data categories to worlds and everything else to the generic one', () => {
    const generic = worldFor({ slug: 'never-heard-of-it' }).List
    expect(generic).toBe(GenericWorld)
    for (const slug of ['pharmacy', 'clinic', 'restaurant', 'lab', 'supermarket', 'makeup']) {
      expect(worldFor({ slug }).List).not.toBe(generic)
    }
    expect(new Set(['pharmacy', 'clinic', 'restaurant', 'lab', 'supermarket', 'makeup'].map((s) => worldFor({ slug: s }).List)).size).toBe(6)
  })
})

describe('worldFor with doctors', () => {
  it('a category that lists doctors and has no world of its own gets the clinics world', () => {
    expect(worldFor({ slug: 'dental', supportsDoctors: true }).List).toBe(worldFor({ slug: 'clinic' }).List)
    expect(worldFor({ slug: 'dental' }).List).toBe(GenericWorld)
  })
})

describe('pharmacy world', () => {
  it('shows the answer with the huge distance and the call line; services come from data', () => {
    renderUi(<PharmacyWorld category={pharmacy} />)
    expect(screen.getByTestId('pharmacy-answer')).toBeTruthy()
    expect(screen.getByText('اتصل واسأل على الدوا')).toBeTruthy()
    expect(screen.getByLabelText('24 ساعة')).toBeTruthy()
    expect(screen.getByLabelText('قياس ضغط الدم')).toBeTruthy()
    expect(screen.queryByLabelText('اسم الصيدلي المسؤول')).toBeNull()
    fireEvent.press(screen.getByLabelText('قياس ضغط الدم'))
    expect(lastParams().attrs).toEqual({ bloodPressure: 'true' })
  })
})

describe('lab world', () => {
  it('two big choices and the test index come from the definitions; the home visit narrows the list', () => {
    renderUi(<LabWorld category={lab} />)
    expect(screen.getByRole('header', { name: 'محتاج تحليل؟' })).toBeTruthy()
    fireEvent.press(screen.getByLabelText('سحب من البيت'))
    expect(lastParams().attrs).toEqual({ homeVisit: 'true' })
    fireEvent.press(screen.getByLabelText('أروح المعمل'))
    expect(lastParams().attrs).toEqual({})
    fireEvent.press(screen.getByLabelText('تحاليل دم'))
    expect(lastParams().attrs).toEqual({ tests: 'blood' })
    expect(screen.getByText('اسأل المعمل على التجهيز قبل ما تروح')).toBeTruthy()
  })
})

describe('supermarket world', () => {
  it('draws every section option as a shelf (a new option included) and filters by one', () => {
    renderUi(<SupermarketWorld category={market} />)
    expect(screen.getByRole('header', { name: 'ناقصك إيه في البيت؟' })).toBeTruthy()
    expect(screen.getByLabelText('قسم جديد')).toBeTruthy()
    fireEvent.press(screen.getByLabelText('خضار وفاكهة'))
    expect(lastParams().attrs).toEqual({ sections: 'produce' })
    fireEvent.press(screen.getByLabelText('بيوصّل'))
    expect(lastParams().delivery).toBe(true)
  })
})

describe('makeup world', () => {
  it('products and badges are filters from the definitions; a place without a photo gets the swatch panel', () => {
    renderUi(<MakeupWorld category={makeup} />)
    expect(screen.getByRole('header', { name: 'عايزة تدلّعي نفسك؟' })).toBeTruthy()
    expect(screen.getByTestId('boutique-fallback')).toBeTruthy()
    fireEvent.press(screen.getByText('ميكب أرتست'))
    expect(lastParams().attrs).toEqual({ artist: 'true' })
  })
})

describe('a category with no places yet', () => {
  it('every new world says we are collecting them instead of an empty list', () => {
    mockArea.data = { nameAr: 'فاقوس', categories: [] }
    mockBrowse.mockReturnValue(result([]))
    for (const [World, c, word] of [
      [LabWorld, lab, 'المعامل'],
      [SupermarketWorld, market, 'السوبر ماركت'],
      [MakeupWorld, makeup, 'المحلات'],
    ] as const) {
      const { unmount } = renderUi(<World category={c} />)
      expect(screen.getByText(new RegExp('لسه بنجمع'))).toBeTruthy()
      unmount()
      void word
    }
  })
})

describe('non-filterable fields are never offered as filters (the API answers 400)', () => {
  const off = (c: Category) => ({ ...c, attributes: c.attributes.map((d) => ({ ...d, filterable: false })) })
  it('lab, supermarket and makeup show no filter controls from them', () => {
    renderUi(<LabWorld category={off(lab)} />)
    expect(screen.queryByLabelText('سحب من البيت')).toBeNull()
    expect(screen.queryByLabelText('تحاليل دم')).toBeNull()
    renderUi(<SupermarketWorld category={off(market)} />)
    expect(screen.queryByLabelText('خضار وفاكهة')).toBeNull()
    renderUi(<MakeupWorld category={off(makeup)} />)
    expect(screen.queryByText('ميكب أرتست')).toBeNull()
  })
})

describe('a stale zero count does not hide places that are there', () => {
  it('shows the list when the area count says 0 but a place loaded', () => {
    mockArea.data = { nameAr: 'فاقوس', categories: [] }
    mockBrowse.mockReturnValue(result([place()]))
    renderUi(<SupermarketWorld category={market} />)
    expect(screen.queryByText(/لسه بنجمع/)).toBeNull()
    expect(screen.getByText('مكان تجربة')).toBeTruthy()
  })
})
