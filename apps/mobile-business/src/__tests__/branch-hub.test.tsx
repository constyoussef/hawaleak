import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import type { InternalAxiosRequestConfig } from 'axios'
import type { BusinessRole, MyBusiness } from '@hawaleak/types'
import { ThemeProvider } from '@/theme'
import BranchHub from '@/app/(app)/branch/[id]'
import Branches from '@/app/(app)/branches'
import { ContactSection } from '@/components/branch/ContactSection'
import { DetailsSection } from '@/components/branch/DetailsSection'
import { DoctorsSection } from '@/components/branch/DoctorsSection'
import { HoursSection } from '@/components/branch/HoursSection'
import { PhotosSection } from '@/components/branch/PhotosSection'
import { StatusSection, STATUS_TEXT } from '@/components/branch/StatusSection'
import { api } from '@/lib/auth'
import { ERROR_TEXT, SAVE_FAILED_MESSAGE, saveErrorMessage, useBranchSync } from '@/lib/ownerApi'
import { buildContactUpdate, buildDetailsUpdate, buildPhotosUpdate, cleanPhone, phoneProblem } from '@/lib/ownerPayload'
import { buildPracticeInput, parseFee } from '@/lib/doctorForm'
import { fromWeekly, toWeekly } from '@/lib/hoursForm'
import { draftToException, emptyExceptionDraft } from '@/lib/ownerHours'
import { MAX_OVERRIDE_MS, overrideUntil } from '@/lib/ownerStatus'
import { canEditBranch } from '@/lib/roles'
import { useBusinessStore } from '@/store/useBusinessStore'
import * as photos from '@/lib/photos'

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '0.1.0' } } }))
jest.mock('expo-image-picker', () => ({}))
jest.mock('expo-image-manipulator', () => ({ SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: jest.fn() }))
jest.mock('expo-file-system/legacy', () => ({
  FileSystemUploadType: { BINARY_CONTENT: 0 },
  uploadAsync: jest.fn(),
}))
let mockParams: Record<string, string> = { id: 'p1' }
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}))

const place = (over: Record<string, unknown> = {}) =>
  ({
    id: 'p1',
    name: 'Branch',
    nameAr: 'فرع',
    businessId: 'b1',
    type: 'RESTAURANT',
    category: { slug: 'restaurant', supportsDoctors: false },
    openStatus: { openNow: true },
    statusOverride: null,
    overrideUntil: null,
    phone: '0101111111',
    whatsapp: null,
    offerings: 'بيتزا',
    hasDelivery: false,
    coverImage: null,
    menuUrl: null,
    hours: [],
    hoursExceptions: [],
    updatedAt: '2026-12-01T00:00:00Z',
    ...over,
  }) as never

let calls: InternalAxiosRequestConfig[] = []
let replies: Record<string, { status: number; data?: unknown }> = {}

beforeEach(() => {
  calls = []
  replies = {}
  mockParams = { id: 'p1' }
  useBranchSync.setState({ tick: 0 })
  useBusinessStore.setState({ items: [], status: 'idle', currentId: null })
  api.defaults.adapter = async (config) => {
    calls.push(config)
    const key = `${config.method?.toUpperCase()} ${config.url}`
    const reply = replies[key] ?? { status: 404 }
    const response = { status: reply.status, data: reply.data, statusText: '', headers: {}, config }
    if (reply.status >= 400)
      throw Object.assign(new Error(`HTTP ${reply.status}`), { isAxiosError: true, config, response })
    return response
  }
})

const wrap = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>)
const body = (c: InternalAxiosRequestConfig) => (typeof c.data === 'string' ? JSON.parse(c.data) : c.data)
const last = () => calls[calls.length - 1]
const biz = (role: BusinessRole): MyBusiness =>
  ({
    membershipId: 'm',
    role,
    placeIds: [],
    version: 1,
    business: { id: 'b1', name: 'B', nameAr: 'ب', status: 'ACTIVE', branches: [] },
  }) as unknown as MyBusiness

describe('payload builders (same as owner mode)', () => {
  it('contact: cleans digits and clears empties with null', () => {
    expect(buildContactUpdate('٠١٠ 1234 5678', '')).toEqual({ phone: '01012345678', whatsapp: null })
    expect(cleanPhone('+20 100 123 4567')).toBe('+201001234567')
  })
  it('contact validation: empty ok, 8 to 15 digits', () => {
    expect(phoneProblem('')).toBeNull()
    expect(phoneProblem('0101234')).not.toBeNull()
    expect(phoneProblem('01012345678')).toBeNull()
    expect(phoneProblem('1234567890123456')).not.toBeNull()
  })
  it('details: trims and caps offerings', () => {
    expect(buildDetailsUpdate('  بيتزا  ', true)).toEqual({ offerings: 'بيتزا', hasDelivery: true })
    expect(buildDetailsUpdate('x'.repeat(400), false).offerings).toHaveLength(300)
  })
  it('photos: only the changed slot', () => {
    expect(buildPhotosUpdate({ coverImage: 'https://x/y.jpg' })).toEqual({ coverImage: 'https://x/y.jpg' })
    expect(buildPhotosUpdate({})).toEqual({})
  })
  it('doctor: fee and booking, empties clear; hours never sent', () => {
    expect(buildPracticeInput({ fee: '١٥٠ ج', bookingByPhone: true, bookingPhone: ' 0100 ' })).toEqual({
      fee: 150,
      bookingByPhone: true,
      bookingPhone: '0100',
    })
    expect(buildPracticeInput({ fee: '', bookingByPhone: false, bookingPhone: '' })).toEqual({
      fee: null,
      bookingByPhone: false,
      bookingPhone: null,
    })
    expect(parseFee('999999')).toBe(100000)
  })
  it('weekly hours round trip and exception validation', () => {
    const rows = toWeekly({ mode: 'same', interval: { opens: 540, closes: 1380 }, closedDays: [5] })
    expect(rows).toHaveLength(6)
    expect(fromWeekly(rows)).toEqual({ mode: 'same', interval: { opens: 540, closes: 1380 }, closedDays: [5] })
    expect(toWeekly({ mode: 'always' })).toHaveLength(7)
    const d = emptyExceptionDraft('2026-12-20')
    expect(draftToException(d)).toEqual({ startsOn: '2026-12-20', endsOn: '2026-12-20', closed: true, label: null })
    expect(draftToException({ ...d, endsOn: '2026-12-19' })).toBe('تاريخ النهاية قبل تاريخ البداية')
    expect(draftToException({ ...d, closed: false, opens: 600, closes: 600 })).toMatch(/نفس الوقت/)
  })
  it('override durations stay in the future and within 24h', () => {
    const now = new Date('2026-12-12T10:00:00Z')
    expect(overrideUntil('hour', now)).toBe('2026-12-12T11:00:00.000Z')
    expect(overrideUntil('threeHours', now)).toBe('2026-12-12T13:00:00.000Z')
    const end = new Date(overrideUntil('endOfDay', now)).getTime()
    expect(end).toBeGreaterThan(now.getTime())
    expect(end - now.getTime()).toBeLessThanOrEqual(MAX_OVERRIDE_MS)
  })
  it('error messages: 403, 404, 400/422 and the rest', () => {
    const e = (status: number) => ({ isAxiosError: true, response: { status } })
    expect(saveErrorMessage(e(403))).toBe(ERROR_TEXT.forbidden)
    expect(saveErrorMessage(e(404))).toBe(ERROR_TEXT.notFound)
    expect(saveErrorMessage(e(422))).toBe(ERROR_TEXT.invalid)
    expect(saveErrorMessage(new Error('x'))).toBe(SAVE_FAILED_MESSAGE)
  })
  it('role gating follows the role table', () => {
    expect(['OWNER', 'ADMIN', 'BRANCH_MANAGER', 'EDITOR'].every((r) => canEditBranch(r as BusinessRole))).toBe(true)
    expect(canEditBranch('STAFF')).toBe(false)
    expect(canEditBranch('VIEWER')).toBe(false)
  })
})

describe('status override', () => {
  it('open now: pick a duration sends CLOSED with until, then reports the saved branch', async () => {
    replies['PUT /owner/places/p1/status'] = { status: 200, data: place({ openStatus: { openNow: false } }) }
    const onPlace = jest.fn()
    wrap(<StatusSection place={place()} onPlace={onPlace} canEdit />)
    fireEvent.press(screen.getByRole('button', { name: STATUS_TEXT.closeIt }))
    fireEvent.press(screen.getByRole('button', { name: 'ساعة' }))
    await waitFor(() => expect(onPlace).toHaveBeenCalled())
    expect(last().url).toBe('/owner/places/p1/status')
    const b = body(last())
    expect(b.status).toBe('CLOSED')
    const ms = new Date(b.until).getTime() - Date.now()
    expect(ms).toBeGreaterThan(55 * 60_000)
    expect(ms).toBeLessThan(61 * 60_000)
    expect(useBranchSync.getState().tick).toBe(1)
  })

  it('closed now: sends OPEN; clear sends status null', async () => {
    const future = new Date(Date.now() + 3_600_000).toISOString()
    replies['PUT /owner/places/p1/status'] = { status: 200, data: place() }
    wrap(
      <StatusSection
        place={place({ openStatus: { openNow: false }, statusOverride: 'CLOSED', overrideUntil: future })}
        onPlace={jest.fn()}
        canEdit
      />,
    )
    fireEvent.press(screen.getByRole('button', { name: STATUS_TEXT.clear }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(body(last())).toEqual({ status: null })
    fireEvent.press(screen.getByRole('button', { name: STATUS_TEXT.openIt }))
    fireEvent.press(screen.getByRole('button', { name: '3 ساعات' }))
    await waitFor(() => expect(calls).toHaveLength(2))
    expect(body(last()).status).toBe('OPEN')
  })

  it('shows the API 403 in Arabic', async () => {
    replies['PUT /owner/places/p1/status'] = { status: 403 }
    wrap(<StatusSection place={place()} onPlace={jest.fn()} canEdit />)
    fireEvent.press(screen.getByRole('button', { name: STATUS_TEXT.closeIt }))
    fireEvent.press(screen.getByRole('button', { name: 'ساعة' }))
    expect(await screen.findByText(ERROR_TEXT.forbidden)).toBeTruthy()
    expect(useBranchSync.getState().tick).toBe(0)
  })

  it('read-only role has no controls', () => {
    wrap(<StatusSection place={place()} onPlace={jest.fn()} canEdit={false} />)
    expect(screen.queryByRole('button', { name: STATUS_TEXT.closeIt })).toBeNull()
  })
})

describe('hours', () => {
  it('PUT weekly with sorted exceptions', async () => {
    replies['PUT /owner/places/p1/hours'] = { status: 200, data: place() }
    const onPlace = jest.fn()
    wrap(<HoursSection place={place({ hours: toWeekly({ mode: 'always' }) })} onPlace={onPlace} canEdit />)
    fireEvent.press(screen.getByRole('button', { name: 'حفظ المواعيد' }))
    await waitFor(() => expect(onPlace).toHaveBeenCalled())
    expect(last().method).toBe('put')
    const b = body(last())
    expect(b.weekly).toHaveLength(7)
    expect(b.weekly[0]).toMatchObject({ opensMin: 0, closesMin: 1440 })
    expect(b.exceptions).toEqual([])
  })

  it('a 422 shows the invalid-data message', async () => {
    replies['PUT /owner/places/p1/hours'] = { status: 422 }
    wrap(<HoursSection place={place()} onPlace={jest.fn()} canEdit />)
    fireEvent.press(screen.getByRole('button', { name: 'حفظ المواعيد' }))
    expect(await screen.findByText(ERROR_TEXT.invalid)).toBeTruthy()
  })
})

describe('contact', () => {
  it('blocks save on a bad number, then PATCHes the cleaned numbers', async () => {
    replies['PATCH /owner/places/p1'] = { status: 200, data: place() }
    const onPlace = jest.fn()
    wrap(<ContactSection place={place()} onPlace={onPlace} canEdit />)
    fireEvent.changeText(screen.getByLabelText('رقم الواتساب'), '123')
    expect(screen.getByRole('button', { name: 'حفظ الأرقام' }).props.accessibilityState.disabled).toBe(true)
    fireEvent.changeText(screen.getByLabelText('رقم الواتساب'), '٠١٠٢٣٤٥٦٧٨٩')
    fireEvent.press(screen.getByRole('button', { name: 'حفظ الأرقام' }))
    await waitFor(() => expect(onPlace).toHaveBeenCalled())
    expect(body(last())).toEqual({ phone: '0101111111', whatsapp: '01023456789' })
  })
})

describe('details', () => {
  it('PATCHes offerings and delivery', async () => {
    replies['PATCH /owner/places/p1'] = { status: 200, data: place() }
    wrap(<DetailsSection place={place()} onPlace={jest.fn()} canEdit />)
    fireEvent.changeText(screen.getByLabelText('بتقدّم إيه؟'), ' كريب ')
    fireEvent(screen.getByRole('switch', { name: 'عندكم توصيل؟' }), 'press')
    fireEvent.press(screen.getByRole('button', { name: 'حفظ التفاصيل' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(body(last())).toEqual({ offerings: 'كريب', hasDelivery: true })
  })
})

describe('photos', () => {
  it('presign, upload, then PATCH the public URL', async () => {
    const fs = jest.requireMock('expo-file-system/legacy')
    jest.spyOn(photos, 'captureStorefront').mockResolvedValue('file:///a.jpg')
    replies['POST /uploads/presign'] = {
      status: 201,
      data: { data: { uploadUrl: 'https://r2/up', publicUrl: 'https://cdn/a.jpg', key: 'k' } },
    }
    replies['PATCH /owner/places/p1'] = { status: 200, data: place({ coverImage: 'https://cdn/a.jpg' }) }
    fs.uploadAsync.mockResolvedValue({ status: 200 })
    const onPlace = jest.fn()
    wrap(<PhotosSection place={place()} onPlace={onPlace} canEdit showMenu={false} />)
    fireEvent.press(screen.getByRole('button', { name: 'صوّر المكان' }))
    await waitFor(() => expect(onPlace).toHaveBeenCalled())
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['post /uploads/presign', 'patch /owner/places/p1'])
    expect(body(calls[0])).toEqual({ contentType: 'image/jpeg' })
    expect(fs.uploadAsync).toHaveBeenCalledWith(
      'https://r2/up',
      'file:///a.jpg',
      expect.objectContaining({ httpMethod: 'PUT', headers: { 'Content-Type': 'image/jpeg' } }),
    )
    expect(body(last())).toEqual({ coverImage: 'https://cdn/a.jpg' })
  })

  it('a failed upload shows the upload error and does not PATCH', async () => {
    const fs = jest.requireMock('expo-file-system/legacy')
    jest.spyOn(photos, 'captureStorefront').mockResolvedValue('file:///a.jpg')
    replies['POST /uploads/presign'] = {
      status: 201,
      data: { data: { uploadUrl: 'https://r2/up', publicUrl: 'https://cdn/a.jpg', key: 'k' } },
    }
    fs.uploadAsync.mockResolvedValue({ status: 500 })
    wrap(<PhotosSection place={place()} onPlace={jest.fn()} canEdit showMenu={false} />)
    fireEvent.press(screen.getByRole('button', { name: 'صوّر المكان' }))
    expect(await screen.findByText(ERROR_TEXT.upload)).toBeTruthy()
    expect(calls.some((c) => c.method === 'patch')).toBe(false)
  })

  it('cancelling the camera does nothing and shows no error', async () => {
    jest.spyOn(photos, 'captureStorefront').mockResolvedValue(null)
    wrap(<PhotosSection place={place()} onPlace={jest.fn()} canEdit showMenu={false} />)
    fireEvent.press(screen.getByRole('button', { name: 'صوّر المكان' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'صوّر المكان' })).toBeTruthy())
    expect(calls).toHaveLength(0)
    expect(screen.queryByText(ERROR_TEXT.upload)).toBeNull()
  })
})

describe('doctors', () => {
  const doctor = {
    id: 'd1',
    name: 'Dr',
    nameAr: 'د. أحمد',
    practices: [{ place: { id: 'p1' }, fee: 200, bookingByPhone: false, bookingPhone: null, hours: [] }],
  }
  it('lists the clinic doctors and PUTs fee and booking', async () => {
    replies['GET /doctors'] = { status: 200, data: { items: [doctor] } }
    replies['PUT /owner/places/p1/doctors/d1'] = { status: 200, data: {} }
    wrap(<DoctorsSection placeId="p1" canEdit />)
    expect(await screen.findByText('د. أحمد')).toBeTruthy()
    expect(last().params).toMatchObject({ placeId: 'p1' })
    fireEvent.changeText(screen.getByLabelText('سعر الكشف (جنيه)'), '250')
    fireEvent(screen.getByRole('switch', { name: 'الحجز بالتليفون' }), 'press')
    fireEvent.press(screen.getByRole('button', { name: 'حفظ' }))
    await waitFor(() => expect(last().method).toBe('put'))
    expect(body(last())).toEqual({ fee: 250, bookingByPhone: true, bookingPhone: null })
  })
  it('shows the 403 from the API', async () => {
    replies['GET /doctors'] = { status: 200, data: { items: [doctor] } }
    replies['PUT /owner/places/p1/doctors/d1'] = { status: 403 }
    wrap(<DoctorsSection placeId="p1" canEdit />)
    await screen.findByText('د. أحمد')
    fireEvent.press(screen.getByRole('button', { name: 'حفظ' }))
    expect(await screen.findByText(ERROR_TEXT.forbidden)).toBeTruthy()
  })
})

describe('hub screen', () => {
  it('loads the branch; doctors only for clinics', async () => {
    useBusinessStore.setState({ items: [biz('OWNER')], status: 'ready', currentId: 'b1' })
    replies['GET /owner/places/p1'] = { status: 200, data: place() }
    wrap(<BranchHub />)
    expect(await screen.findByText('فرع')).toBeTruthy()
    expect(screen.getByText('الصور')).toBeTruthy()
    expect(screen.queryByText('الدكاترة')).toBeNull()
    expect(screen.getByText('صورة المنيو')).toBeTruthy()
  })

  it('clinic shows doctors', async () => {
    useBusinessStore.setState({ items: [biz('OWNER')], status: 'ready', currentId: 'b1' })
    replies['GET /owner/places/p1'] = {
      status: 200,
      data: place({ type: 'CLINIC', category: { slug: 'clinic', supportsDoctors: true } }),
    }
    replies['GET /doctors'] = { status: 200, data: { items: [] } }
    wrap(<BranchHub />)
    expect(await screen.findByText('الدكاترة')).toBeTruthy()
    expect(screen.queryByText('صورة المنيو')).toBeNull()
  })

  it('viewer sees a read-only notice and no save buttons', async () => {
    useBusinessStore.setState({ items: [biz('VIEWER')], status: 'ready', currentId: 'b1' })
    replies['GET /owner/places/p1'] = { status: 200, data: place() }
    wrap(<BranchHub />)
    expect(await screen.findByText(/صلاحيتك مشاهدة فقط/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'حفظ الأرقام' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'حفظ التفاصيل' })).toBeNull()
  })

  it('404 shows a clear Arabic message', async () => {
    useBusinessStore.setState({ items: [biz('OWNER')], status: 'ready', currentId: 'b1' })
    replies['GET /owner/places/p1'] = { status: 404 }
    wrap(<BranchHub />)
    expect(await screen.findByText(ERROR_TEXT.notFound)).toBeTruthy()
  })

  it('a save refreshes the home list through the sync tick', async () => {
    useBusinessStore.setState({ items: [biz('OWNER')], status: 'ready', currentId: 'b1' })
    replies['GET /owner/places/p1'] = { status: 200, data: place() }
    replies['PATCH /owner/places/p1'] = { status: 200, data: place({ offerings: 'جديد' }) }
    wrap(<BranchHub />)
    await screen.findByText('فرع')
    fireEvent.press(screen.getByRole('button', { name: 'حفظ التفاصيل' }))
    await waitFor(() => expect(useBranchSync.getState().tick).toBe(1))
  })
})

describe('branches tab', () => {
  it('lists branches of the current business', async () => {
    useBusinessStore.setState({ items: [biz('OWNER')], status: 'ready', currentId: 'b1' })
    replies['GET /owner/places'] = { status: 200, data: { items: [place()] } }
    wrap(<Branches />)
    expect(await screen.findByText('فرع')).toBeTruthy()
  })
})
