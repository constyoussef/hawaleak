import { fireEvent, render, screen, waitFor, act } from '@testing-library/react-native'
import type { InternalAxiosRequestConfig } from 'axios'
import type { BusinessRole, MyBusiness } from '@hawaleak/types'
import { ThemeProvider } from '@/theme'
import Home, { HOME_TEXT } from '@/app/(app)/index'
import { BusinessSwitcher } from '@/components/layout/BusinessSwitcher'
import { api, logout, restoreSession, session } from '@/lib/auth'
import { loadBusinesses } from '@/lib/businessData'
import { roleLabel } from '@/lib/roles'
import { CURRENT_BUSINESS_KEY, useBusinessStore } from '@/store/useBusinessStore'

const mockMem = new Map<string, string>()
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockMem.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockMem.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockMem.delete(k)),
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.1.0' } },
}))

const biz = (id: string, name: string, nameAr: string | null, role: BusinessRole = 'OWNER'): MyBusiness =>
  ({
    membershipId: `m-${id}`,
    role,
    placeIds: [],
    version: 1,
    business: { id, name, nameAr, status: 'ACTIVE', branches: [] },
  }) as unknown as MyBusiness

const place = (over: Record<string, unknown>) => ({
  id: 'p',
  name: 'Branch',
  nameAr: null,
  businessId: 'b1',
  openStatus: null,
  statusOverride: null,
  overrideUntil: null,
  ...over,
})

let calls: InternalAxiosRequestConfig[] = []
let replies: Record<string, { status: number; data?: unknown }> = {}
let places: unknown[] = []

beforeEach(() => {
  mockMem.clear()
  calls = []
  places = []
  replies = {}
  useBusinessStore.setState({ items: [], status: 'idle', currentId: null })
  api.defaults.adapter = async (config) => {
    calls.push(config)
    const key = `${config.method?.toUpperCase()} ${config.url}`
    const reply =
      replies[key] ??
      (key === 'GET /owner/places' ? { status: 200, data: { items: places } } : { status: 404 })
    const response = { status: reply.status, data: reply.data, statusText: '', headers: {}, config }
    if (reply.status >= 400)
      throw Object.assign(new Error(`HTTP ${reply.status}`), { isAxiosError: true, config, response })
    return response
  }
})

const wrap = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>)
const setBusinesses = (items: MyBusiness[], currentId: string | null = null) =>
  useBusinessStore.setState({ items, status: 'ready', currentId })

describe('business switcher', () => {
  it('single business: shows the name with no menu', () => {
    setBusinesses([biz('b1', 'Pharma', 'صيدلية النور')])
    wrap(<BusinessSwitcher />)
    expect(screen.getByText('صيدلية النور')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('multiple: opens a list and switching persists the choice', () => {
    setBusinesses([biz('b1', 'A', 'أ'), biz('b2', 'B', 'ب')])
    wrap(<BusinessSwitcher />)
    expect(screen.getByText('أ')).toBeTruthy()
    fireEvent.press(screen.getByRole('button'))
    fireEvent.press(screen.getByRole('radio', { name: 'ب' }))
    expect(useBusinessStore.getState().currentId).toBe('b2')
    expect(mockMem.get(CURRENT_BUSINESS_KEY)).toBe('b2')
    expect(screen.getAllByText('ب').length).toBeGreaterThan(0)
  })

  it('falls back to the first business when the stored id is gone', () => {
    setBusinesses([biz('b1', 'A', 'أ'), biz('b2', 'B', 'ب')], 'deleted')
    wrap(<BusinessSwitcher />)
    expect(screen.getByText('أ')).toBeTruthy()
  })

  it('uses the stored id when it is in the list', () => {
    setBusinesses([biz('b1', 'A', 'أ'), biz('b2', 'B', 'ب')], 'b2')
    wrap(<BusinessSwitcher />)
    expect(screen.getByText('ب')).toBeTruthy()
  })

  it('hydrate reads the stored selection; sign-out clears it', async () => {
    mockMem.set(CURRENT_BUSINESS_KEY, 'b2')
    mockMem.set('hawaleak_business_access', 'acc')
    mockMem.set('hawaleak_business_refresh', 'ref')
    mockMem.set('hawaleak_business_meta', JSON.stringify({ user: { id: 'u1' } }))
    await restoreSession()
    expect(useBusinessStore.getState().currentId).toBe('b2')
    await logout()
    await waitFor(() => expect(mockMem.has(CURRENT_BUSINESS_KEY)).toBe(false))
    expect(useBusinessStore.getState().currentId).toBeNull()
    expect(useBusinessStore.getState().items).toEqual([])
    await session.signOut()
  })

  it('loadBusinesses reads GET /me/businesses into the store', async () => {
    replies['GET /me/businesses'] = { status: 200, data: { items: [biz('b1', 'A', null)] } }
    await expect(loadBusinesses()).resolves.toBe(true)
    expect(useBusinessStore.getState().items).toHaveLength(1)
    replies['GET /me/businesses'] = { status: 500 }
    await expect(loadBusinesses()).resolves.toBe(false)
    expect(useBusinessStore.getState().items).toHaveLength(1)
  })
})

describe('home (the shop front)', () => {
  it('empty business: shows the name, the role in Arabic and the empty state', async () => {
    setBusinesses([biz('b1', 'Pharma', 'صيدلية النور', 'BRANCH_MANAGER')])
    wrap(<Home />)
    expect(await screen.findByText(HOME_TEXT.noBranches)).toBeTruthy()
    expect(screen.getByText('صيدلية النور')).toBeTruthy()
    expect(screen.getByText('مدير فرع')).toBeTruthy()
    expect(roleLabel('OWNER')).toBe('صاحب النشاط')
  })

  it('shows the first branch of this business as the shop, open', async () => {
    places = [
      place({ id: 'p4', name: 'Other business', businessId: 'b2', openStatus: { openNow: true } }),
      place({ id: 'p1', name: 'Open one', nameAr: 'فرع مفتوح', openStatus: { openNow: true } }),
    ]
    setBusinesses([biz('b1', 'A', 'أ'), biz('b2', 'B', 'ب')], 'b1')
    wrap(<Home />)
    expect((await screen.findAllByText('فرع مفتوح')).length).toBeGreaterThan(0)
    expect(screen.getAllByText(HOME_TEXT.open)[0]).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'اقفل المحل' }).props.accessibilityState.checked).toBe(true)
    expect(screen.queryByText('Other business')).toBeNull()
  })

  it('closed shop says so in words and the switch is off', async () => {
    places = [place({ id: 'p1', name: 'Closed one', openStatus: { openNow: false } })]
    setBusinesses([biz('b1', 'A', 'أ')], 'b1')
    wrap(<Home />)
    expect((await screen.findAllByText(HOME_TEXT.closed))[0]).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'افتح المحل' }).props.accessibilityState.checked).toBe(false)
  })

  it('an active override is shown and can be cleared; an ended one is ignored', async () => {
    const future = new Date(Date.now() + 3_600_000).toISOString()
    const past = new Date(Date.now() - 3_600_000).toISOString()
    places = [
      place({ id: 'p1', name: 'Overridden', statusOverride: 'CLOSED', overrideUntil: future, openStatus: { openNow: false } }),
    ]
    setBusinesses([biz('b1', 'A', null)], 'b1')
    const first = wrap(<Home />)
    expect((await screen.findAllByText(/^متسجل: مقفول لحد/)).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'رجّع للمواعيد العادية' })).toBeTruthy()
    first.unmount()
    places = [
      place({ id: 'p2', name: 'Ended', statusOverride: 'OPEN', overrideUntil: past, openStatus: { openNow: false } }),
    ]
    wrap(<Home />)
    expect((await screen.findAllByText('Ended')).length).toBeGreaterThan(0)
    expect(screen.queryByText(/^متسجل:/)).toBeNull()
  })

  it('the switch asks for how long, then sends the override and updates the shop', async () => {
    places = [place({ id: 'p1', name: 'Shop', openStatus: { openNow: true } })]
    setBusinesses([biz('b1', 'A', 'أ')], 'b1')
    const future = new Date(Date.now() + 3_600_000).toISOString()
    replies['PUT /owner/places/p1/status'] = {
      status: 200,
      data: place({ id: 'p1', name: 'Shop', statusOverride: 'CLOSED', overrideUntil: future, openStatus: { openNow: false } }),
    }
    wrap(<Home />)
    fireEvent.press(await screen.findByRole('switch', { name: 'اقفل المحل' }))
    fireEvent.press(screen.getByRole('button', { name: 'ساعة' }))
    await waitFor(() => expect(screen.getAllByText(HOME_TEXT.closed)[0]).toBeTruthy())
    const put = calls.find((c) => c.method === 'put')
    expect(put?.url).toBe('/owner/places/p1/status')
    expect(JSON.parse(String(put?.data))).toMatchObject({ status: 'CLOSED' })
  })

  it('a viewer sees the shop but cannot flip the switch', async () => {
    places = [place({ id: 'p1', name: 'Shop', openStatus: { openNow: true } })]
    setBusinesses([biz('b1', 'A', 'أ', 'VIEWER')], 'b1')
    wrap(<Home />)
    const sw = await screen.findByRole('switch', { name: 'اقفل المحل' })
    expect(sw.props.accessibilityState.disabled).toBe(true)
  })

  it('"needs you" lists only what is missing in the data', async () => {
    places = [place({ id: 'p1', name: 'Bare', phone: null, coverImage: null, images: [], hours: [], isOpen24Hours: false })]
    setBusinesses([biz('b1', 'A', 'أ')], 'b1')
    wrap(<Home />)
    expect(await screen.findByText('مفيش رقم تليفون')).toBeTruthy()
    expect(screen.getByText('مفيش صورة للمحل')).toBeTruthy()
    expect(screen.getByText('مواعيد الشغل مش مكتوبة')).toBeTruthy()
  })

  it('a complete branch has nothing that needs you', async () => {
    places = [
      place({
        id: 'p1',
        name: 'Full',
        phone: '01000000000',
        coverImage: 'https://x/y.jpg',
        images: [],
        hours: [{ day: 0 }],
        landmark: 'جنب الجامع',
        openStatus: { openNow: true },
      }),
    ]
    setBusinesses([biz('b1', 'A', 'أ')], 'b1')
    wrap(<Home />)
    expect(await screen.findByText('مفيش حاجة محتاجة منك دلوقتي.')).toBeTruthy()
  })

  it('with several branches a chip picks which one is the shop', async () => {
    places = [
      place({ id: 'p1', name: 'First', businessId: 'b1' }),
      place({ id: 'p2', name: 'Second', businessId: 'b1', openStatus: { openNow: true } }),
    ]
    setBusinesses([biz('b1', 'A', 'أ')], 'b1')
    wrap(<Home />)
    fireEvent.press(await screen.findByRole('button', { name: 'Second' }))
    expect(screen.getByRole('switch', { name: 'اقفل المحل' })).toBeTruthy()
  })

  it('switching business changes the branches shown', async () => {
    places = [
      place({ id: 'p1', name: 'First', businessId: 'b1' }),
      place({ id: 'p2', name: 'Second', businessId: 'b2' }),
    ]
    setBusinesses([biz('b1', 'A', 'أ'), biz('b2', 'B', 'ب')], 'b1')
    wrap(<Home />)
    expect((await screen.findAllByText('First')).length).toBeGreaterThan(0)
    act(() => useBusinessStore.getState().select('b2'))
    expect((await screen.findAllByText('Second')).length).toBeGreaterThan(0)
    expect(screen.queryByText('First')).toBeNull()
  })

  it('error state retries', async () => {
    replies['GET /owner/places'] = { status: 500 }
    setBusinesses([biz('b1', 'A', 'أ')], 'b1')
    wrap(<Home />)
    expect(await screen.findByText(HOME_TEXT.error)).toBeTruthy()
    delete replies['GET /owner/places']
    places = [place({ id: 'p1', name: 'Back' })]
    fireEvent.press(screen.getByRole('button', { name: HOME_TEXT.retry }))
    expect((await screen.findAllByText('Back')).length).toBeGreaterThan(0)
  })

  it('businesses load error shows a retry', async () => {
    useBusinessStore.setState({ items: [], status: 'error', currentId: null })
    replies['GET /me/businesses'] = { status: 200, data: { items: [biz('b1', 'A', 'أ')] } }
    wrap(<Home />)
    fireEvent.press(screen.getByRole('button', { name: HOME_TEXT.retry }))
    expect(await screen.findByText('أ')).toBeTruthy()
  })
})
