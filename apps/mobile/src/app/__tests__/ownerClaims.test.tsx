import type { ReactElement } from 'react'
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { UserRole } from '@hawaleak/types'
import { ToastProvider } from '@/components/ui'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ClaimThisPlace } from '@/components/owner/ClaimThisPlace'
import { useAuthStore } from '@/store/useAuthStore'
import OwnerAccountScreen from '../owner/account'
import AddBusinessScreen from '../owner/add-business'
import ClaimPlaceScreen from '../owner/claim/[placeId]'
import RequestsScreen from '../owner/requests'

const mockPush = jest.fn()
const mockReplace = jest.fn()
const mockPost = jest.fn()
const mockGet = jest.fn()
const mockCapture = jest.fn()
const mockUploadEvidence = jest.fn()
const mockOnline = jest.fn()
const mockClaims = jest.fn()
const mockDrafts = jest.fn()
const mockWithdraw = jest.fn()
let mockParams: Record<string, string> = {}

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: async () => ({ status: 'granted', canAskAgain: true }),
  requestForegroundPermissionsAsync: async () => ({ status: 'granted', canAskAgain: true }),
  getLastKnownPositionAsync: async () => null,
  getCurrentPositionAsync: async () => ({
    coords: { latitude: 30.1, longitude: 31.2, accuracy: 8 },
  }),
  Accuracy: { Highest: 6, Balanced: 3 },
}))
jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}))
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}))
jest.mock('@/lib/api', () => ({
  api: {
    post: (...a: unknown[]) => mockPost(...a),
    get: (...a: unknown[]) => mockGet(...a),
  },
}))
jest.mock('@/lib/evidence', () => ({
  ...jest.requireActual('@/lib/evidence'),
  captureEvidence: () => mockCapture(),
  uploadEvidence: (e: unknown) => mockUploadEvidence(e),
}))
jest.mock('@/hooks/usePlaces', () => ({
  usePlace: () => ({
    data: { id: 'p1', name: 'Nour', nameAr: 'صيدلية النور' },
    isLoading: false,
  }),
}))
jest.mock('@/hooks/useClaims', () => ({
  ...jest.requireActual('@/hooks/useClaims'),
  useOnlineClaims: () => mockOnline(),
  useMyClaims: () => mockClaims(),
  useMyDrafts: () => mockDrafts(),
  useWithdrawClaim: () => ({ mutate: mockWithdraw, isPending: false }),
  useAnswerClaim: () => ({ mutateAsync: jest.fn() }),
}))

jest.mock('@/hooks/useTransfers', () => ({
  useMyTransfers: () => ({ data: [], isPending: false, isError: false }),
  useTransferAction: () => ({ mutate: jest.fn(), isPending: false }),
}))

const render = (ui: ReactElement) =>
  renderUi(<ToastProvider>{ui}</ToastProvider>)

const evidence = {
  uri: 'file:///s.jpg',
  lat: 30.1,
  lng: 31.2,
  accuracyM: 8,
  takenAt: new Date(),
  sizeBytes: 1000,
}
const payload = {
  photoKey: 'evidence/u1/a.jpg',
  photoLat: 30.1,
  photoLng: 31.2,
  photoAccuracyM: 8,
  photoTakenAt: '2026-12-10T10:00:00.000Z',
}
const http = (status: number, message: string, extra: object = {}) => ({
  response: { status, data: { message, ...extra } },
})

const claim = (over: object = {}) => ({
  id: 'c1',
  placeId: 'p1',
  placeName: 'Nour',
  placeNameAr: 'صيدلية النور',
  channel: 'ONLINE',
  status: 'PENDING',
  infoRequest: null,
  reason: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  decidedAt: null,
  ...over,
})
const loaded = <T,>(data: T) => ({
  data,
  isPending: false,
  isError: false,
  refetch: jest.fn(),
})

beforeEach(() => {
  jest.clearAllMocks()
  mockParams = {}
  mockOnline.mockReturnValue(true)
  mockCapture.mockResolvedValue(evidence)
  mockUploadEvidence.mockResolvedValue(payload)
  mockClaims.mockReturnValue(loaded([]))
  mockDrafts.mockReturnValue(loaded([]))
  useAuthStore.setState({
    user: {
      id: 'u1',
      role: UserRole.USER,
      email: null,
      phone: '+201012345678',
    },
    token: 't',
  })
})

describe('claim this place', () => {
  it('happy path: camera photo with GPS, upload, POST /claims, then the status screen', async () => {
    mockParams = { placeId: 'p1' }
    mockPost.mockResolvedValue({ data: { data: claim() } })
    render(<ClaimPlaceScreen />)
    expect(screen.getByText('طلب ملكية «صيدلية النور»')).toBeTruthy()
    expect(screen.getByText('تكون في المكان')).toBeTruthy()

    fireEvent.press(screen.getByText('ابعت طلب الملكية'))
    expect(mockPost).not.toHaveBeenCalled() // needs the photo first

    await act(async () =>
      fireEvent.press(screen.getByLabelText('صوّر واجهة المكان')),
    )
    expect(mockCapture).toHaveBeenCalled()
    fireEvent.changeText(
      screen.getByLabelText('ملاحظة للفريق (اختياري)'),
      'أنا المدير',
    )
    await act(async () => fireEvent.press(screen.getByText('ابعت طلب الملكية')))

    expect(mockUploadEvidence).toHaveBeenCalledWith(evidence)
    expect(mockPost).toHaveBeenCalledWith('/claims', {
      placeId: 'p1',
      ...payload,
      note: 'أنا المدير',
    })
    expect(mockReplace).toHaveBeenCalledWith('/owner/requests')
  })

  it('shows the daily limit and an open claim in Arabic and stays on the screen', async () => {
    mockParams = { placeId: 'p1' }
    render(<ClaimPlaceScreen />)
    await act(async () =>
      fireEvent.press(screen.getByLabelText('صوّر واجهة المكان')),
    )

    mockPost.mockRejectedValueOnce(
      http(429, 'Too many claims today, try again tomorrow'),
    )
    await act(async () => fireEvent.press(screen.getByText('ابعت طلب الملكية')))
    expect(
      screen.getByText('وصلت للحد اليومي للطلبات. جرّب تاني بكره.'),
    ).toBeTruthy()

    mockPost.mockRejectedValueOnce(
      http(409, 'You already have an open claim on this business'),
    )
    await act(async () => fireEvent.press(screen.getByText('ابعت طلب الملكية')))
    expect(
      screen.getByText('عندك طلب مفتوح على المكان ده. استنى نتيجته أو اسحبه.'),
    ).toBeTruthy()
    expect(mockUploadEvidence).toHaveBeenCalledTimes(1) // the photo is uploaded once
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('a camera that cannot open says so; there is no gallery to fall back to', async () => {
    mockParams = { placeId: 'p1' }
    const { EvidenceError } = jest.requireActual('@/lib/evidence')
    mockCapture.mockRejectedValueOnce(new EvidenceError('camera'))
    render(<ClaimPlaceScreen />)
    await act(async () =>
      fireEvent.press(screen.getByLabelText('صوّر واجهة المكان')),
    )
    expect(screen.getByText(/الكاميرا مش متاحة/)).toBeTruthy()
  })

  it('is unavailable while online claims are off', () => {
    mockOnline.mockReturnValue(false)
    mockParams = { placeId: 'p1' }
    render(<ClaimPlaceScreen />)
    expect(screen.getByText('طلب الملكية مش متاح دلوقتي')).toBeTruthy()
  })
})

describe('the claim entry on the place page', () => {
  const place = { id: 'p1' }

  it('is hidden while online claims are off, and for staff', () => {
    mockOnline.mockReturnValue(false)
    const { unmount } = render(<ClaimThisPlace place={place} />)
    expect(screen.queryByText('ده مكانك؟ اطلب ملكيته')).toBeNull()
    unmount()
    mockOnline.mockReturnValue(true)
    useAuthStore.setState({
      user: { id: 's', role: UserRole.ADMIN, email: 'a@b.c', phone: null },
    })
    render(<ClaimThisPlace place={place} />)
    expect(screen.queryByText('ده مكانك؟ اطلب ملكيته')).toBeNull()
  })

  it('goes straight to the claim when signed in, and through sign-up when not', () => {
    const { unmount } = render(<ClaimThisPlace place={place} />)
    fireEvent.press(screen.getByText('ده مكانك؟ اطلب ملكيته'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/owner/claim/[placeId]',
      params: { placeId: 'p1' },
    })
    unmount()
    useAuthStore.setState({ user: null, token: null })
    render(<ClaimThisPlace place={place} />)
    fireEvent.press(screen.getByText('ده مكانك؟ اطلب ملكيته'))
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/owner/account',
      params: { next: '/owner/claim/p1' },
    })
  })
})

describe('sign up', () => {
  const fill = () => {
    fireEvent.changeText(screen.getByLabelText('رقم الموبايل'), '01012345678')
    fireEvent.changeText(screen.getByLabelText('كلمة السر'), 'long-enough')
    fireEvent.changeText(
      screen.getByLabelText('اكتب كلمة السر تاني'),
      'long-enough',
    )
  }
  beforeEach(() => useAuthStore.setState({ user: null, token: null }))

  it('posts phone and password to /auth/owner/signup, keeps the session and continues to `next`', async () => {
    mockParams = { next: '/owner/add-business' }
    mockPost.mockResolvedValue({
      data: {
        data: {
          accessToken: 'tok',
          refreshToken: 'ref',
          user: { id: 'u9', role: 'USER', email: null, phone: '+201012345678' },
        },
      },
    })
    render(<OwnerAccountScreen />)
    fill()
    await act(async () => fireEvent.press(screen.getByText('سجّل وكمّل')))
    expect(mockPost).toHaveBeenCalledWith('/auth/owner/signup', {
      phone: '01012345678',
      password: 'long-enough',
    })
    expect(useAuthStore.getState().token).toBe('tok')
    expect(mockReplace).toHaveBeenCalledWith('/owner/add-business')
  })

  it('a taken phone says so in Arabic and does not sign in', async () => {
    mockPost.mockRejectedValue(
      http(409, 'This phone number is already registered'),
    )
    render(<OwnerAccountScreen />)
    fill()
    await act(async () => fireEvent.press(screen.getByText('سجّل وكمّل')))
    expect(
      screen.getByText('الرقم ده متسجل قبل كده. ادخل بحسابك.'),
    ).toBeTruthy()
    expect(useAuthStore.getState().token).toBeNull()
  })

  it('does not enable sign-up until the passwords match', () => {
    render(<OwnerAccountScreen />)
    fireEvent.changeText(screen.getByLabelText('رقم الموبايل'), '01012345678')
    fireEvent.changeText(screen.getByLabelText('كلمة السر'), 'long-enough')
    fireEvent.changeText(
      screen.getByLabelText('اكتب كلمة السر تاني'),
      'different1',
    )
    expect(screen.getByText('كلمتين السر مش زي بعض')).toBeTruthy()
    fireEvent.press(screen.getByText('سجّل وكمّل'))
    expect(mockPost).not.toHaveBeenCalled()
  })
})

describe('add my business', () => {
  const match = {
    id: 'p7',
    name: 'Nour',
    nameAr: 'صيدلية النور',
    lat: 30.1,
    lng: 31.2,
    distanceM: 40,
    businessStatus: 'ACTIVE',
    reason: 'name',
  }

  const fillForm = async () => {
    fireEvent.press(screen.getByLabelText('صيدلية'))
    fireEvent.changeText(
      screen.getByLabelText('اسم المكان بالعربي'),
      'صيدلية الشفاء',
    )
    fireEvent.changeText(
      screen.getByLabelText('رقم تليفون المكان'),
      '01012345678',
    )
    await act(async () => fireEvent.press(screen.getByText('خد موقعي الحالي')))
  }

  it('no duplicates: creates the draft, then the photo step, then submits for review', async () => {
    mockGet.mockResolvedValue({ data: { items: [] } })
    mockPost.mockImplementation(async (url: string) =>
      url === '/businesses'
        ? { data: { data: { businessId: 'b1' } } }
        : { data: { data: {} } },
    )
    render(<AddBusinessScreen />)
    await fillForm()
    await act(async () => fireEvent.press(screen.getByText('كمّل')))
    expect(mockGet).toHaveBeenCalledWith('/businesses/duplicates', {
      params: {
        lat: 30.1,
        lng: 31.2,
        name: 'صيدلية الشفاء',
        nameAr: 'صيدلية الشفاء',
        phone: '01012345678',
      },
    })
    expect(mockPost).toHaveBeenCalledWith(
      '/businesses',
      expect.objectContaining({
        primaryCategoryId: 'cat_pharmacy',
        notDuplicateOf: [],
      }),
    )

    await act(async () =>
      fireEvent.press(screen.getByLabelText('صوّر واجهة المكان')),
    )
    await act(async () => fireEvent.press(screen.getByText('ابعت للمراجعة')))
    expect(mockPost).toHaveBeenLastCalledWith(
      '/businesses/b1/submit',
      expect.objectContaining(payload),
    )
    expect(mockReplace).toHaveBeenCalledWith('/owner/requests')
  })

  it('duplicates: "not mine" for each match unlocks continuing, and the ids are sent as notDuplicateOf', async () => {
    mockGet.mockResolvedValue({ data: { items: [match] } })
    mockPost.mockResolvedValue({ data: { data: { businessId: 'b1' } } })
    render(<AddBusinessScreen />)
    await fillForm()
    await act(async () => fireEvent.press(screen.getByText('كمّل')))
    expect(screen.getByText('ممكن المكان ده موجود أصلاً')).toBeTruthy()
    expect(screen.getByText('صيدلية النور')).toBeTruthy()
    expect(mockPost).not.toHaveBeenCalled()

    fireEvent.press(screen.getByText('كمّل بإضافة نشاطي'))
    expect(mockPost).not.toHaveBeenCalled() // still disabled
    fireEvent.press(screen.getByText('مش مكاني'))
    await act(async () =>
      fireEvent.press(screen.getByText('كمّل بإضافة نشاطي')),
    )
    expect(mockPost).toHaveBeenCalledWith(
      '/businesses',
      expect.objectContaining({ notDuplicateOf: ['p7'] }),
    )
  })

  it('duplicates: "this is mine" opens the claim for that place instead', async () => {
    mockGet.mockResolvedValue({ data: { items: [match] } })
    render(<AddBusinessScreen />)
    await fillForm()
    await act(async () => fireEvent.press(screen.getByText('كمّل')))
    fireEvent.press(screen.getByText('ده مكاني، اطلب ملكيته'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/owner/claim/[placeId]',
      params: { placeId: 'p7' },
    })
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('a 409 with matches from the create call shows the duplicate step', async () => {
    mockGet.mockResolvedValue({ data: { items: [] } })
    mockPost.mockRejectedValue(
      http(409, 'This place may already be on Hawaleak', { matches: [match] }),
    )
    render(<AddBusinessScreen />)
    await fillForm()
    await act(async () => fireEvent.press(screen.getByText('كمّل')))
    expect(screen.getByText('ممكن المكان ده موجود أصلاً')).toBeTruthy()
  })

  it('outside the service area is a 422 in Arabic on the form', async () => {
    mockGet.mockResolvedValue({ data: { items: [] } })
    mockPost.mockRejectedValue(
      http(422, 'Hawaleak does not cover this location yet'),
    )
    render(<AddBusinessScreen />)
    await fillForm()
    await act(async () => fireEvent.press(screen.getByText('كمّل')))
    expect(
      screen.getByText(
        'حواليك لسه مش في المنطقة دي. اختار مكان جوه المناطق اللي بنغطيها.',
      ),
    ).toBeTruthy()
  })
})

describe('my requests', () => {
  it('lists every state with its own label, the question, the reason and the retry date', () => {
    mockClaims.mockReturnValue(
      loaded([
        claim({ id: 'a', status: 'PENDING', placeNameAr: 'أ' }),
        claim({ id: 'b', status: 'UNDER_REVIEW', placeNameAr: 'ب' }),
        claim({
          id: 'c',
          status: 'MORE_INFO_REQUIRED',
          placeNameAr: 'ج',
          infoRequest: 'الرقم ده بتاع مين؟',
        }),
        claim({ id: 'd', status: 'APPROVED', placeNameAr: 'د' }),
        claim({
          id: 'e',
          status: 'REJECTED',
          placeNameAr: 'هـ',
          reason: 'الصورة مش واضحة',
          decidedAt: new Date(Date.now() + 86_400_000).toISOString(),
        }),
        claim({
          id: 'f',
          status: 'WITHDRAWN',
          placeNameAr: 'و',
          reason: 'claimant',
        }),
      ]),
    )
    render(<RequestsScreen />)
    for (const label of [
      'في الانتظار',
      'بيتراجع',
      'محتاجين منك معلومة',
      'اتقبل',
      'اترفض',
      'اتسحب',
    ])
      expect(screen.getByText(label)).toBeTruthy()
    // One soft pill per claim, in the tone of its state.
    const tones = ['wait', 'wait', 'action', 'good', 'bad', 'muted']
    for (const tone of new Set(tones))
      expect(screen.getAllByTestId(`claim-pill-${tone}`)).toHaveLength(tones.filter((t) => t === tone).length)
    expect(screen.getByLabelText('محتاجين منك معلومة').props.testID).toBe('claim-pill-action')
    expect(screen.getByLabelText('اترفض').props.testID).toBe('claim-pill-bad')
    expect(screen.getByText('سؤال الفريق: الرقم ده بتاع مين؟')).toBeTruthy()
    expect(screen.getByText('السبب: الصورة مش واضحة')).toBeTruthy()
    expect(screen.getByText(/تقدر تقدّم تاني بعد/)).toBeTruthy()
    expect(screen.queryByText('السبب: claimant')).toBeNull()
  })

  it('more info opens the answer screen; open claims can be withdrawn after a confirmation', () => {
    mockClaims.mockReturnValue(
      loaded([
        claim({ id: 'c', status: 'MORE_INFO_REQUIRED', infoRequest: 'س' }),
        claim({ id: 'a', status: 'APPROVED' }),
      ]),
    )
    render(<RequestsScreen />)
    fireEvent.press(screen.getByText('رد على الفريق'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/owner/answer/[id]',
      params: { id: 'c' },
    })

    fireEvent.press(screen.getByText('اسحب الطلب'))
    expect(mockWithdraw).not.toHaveBeenCalled()
    fireEvent.press(screen.getAllByText('اسحب الطلب')[1])
    expect(mockWithdraw).toHaveBeenCalledWith('c', expect.any(Object))
  })

  it('an unsent draft is resumed; a rejected draft is fixed and sent again', () => {
    const draft = (verification: string) => ({
      business: {
        id: 'b1',
        name: 'Shifa',
        nameAr: 'الشفاء',
        status: 'DRAFT',
        verification,
        branches: [{ id: 'p1' }],
      },
    })
    mockDrafts.mockReturnValue(loaded([draft('UNVERIFIED')]))
    const { unmount } = render(<RequestsScreen />)
    fireEvent.press(screen.getByText('كمّل وابعت للمراجعة'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/owner/submit/[businessId]',
      params: { businessId: 'b1' },
    })
    unmount()

    mockDrafts.mockReturnValue(loaded([draft('REJECTED')]))
    mockClaims.mockReturnValue(
      loaded([
        claim({
          status: 'REJECTED',
          reason: 'مش واضح',
          decidedAt: '2026-12-01T00:00:00.000Z',
        }),
      ]),
    )
    render(<RequestsScreen />)
    fireEvent.press(screen.getByText('عدّل وابعت تاني'))
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/owner/submit/[businessId]',
      params: { businessId: 'b1' },
    })
  })

  it('empty and error states', async () => {
    const { unmount } = render(<RequestsScreen />)
    expect(screen.getByText('مفيش طلبات لسه')).toBeTruthy()
    fireEvent.press(screen.getByText('ضيف نشاطي'))
    expect(mockPush).toHaveBeenCalledWith('/owner/add-business')
    unmount()
    const refetch = jest.fn()
    mockClaims.mockReturnValue({ isPending: false, isError: true, refetch })
    render(<RequestsScreen />)
    await waitFor(() => expect(screen.getByText('إعادة المحاولة')).toBeTruthy())
  })
})
