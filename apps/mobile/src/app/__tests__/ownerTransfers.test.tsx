import type { ReactElement } from 'react'
import { fireEvent, screen } from '@testing-library/react-native'
import { UserRole } from '@hawaleak/types'
import { ToastProvider } from '@/components/ui'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { transferError, transferView } from '@/lib/ownerTransfers'
import RequestsScreen from '../owner/requests'

const mockTransfers = jest.fn()
const mockAct = jest.fn()
const mockClaims = jest.fn()
const mockDrafts = jest.fn()

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  Redirect: () => null,
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}))
jest.mock('@/lib/api', () => ({ api: { post: jest.fn(), get: jest.fn() } }))
jest.mock('@/hooks/useClaims', () => ({
  ...jest.requireActual('@/hooks/useClaims'),
  useOnlineClaims: () => true,
  useMyClaims: () => mockClaims(),
  useMyDrafts: () => mockDrafts(),
  useWithdrawClaim: () => ({ mutate: jest.fn(), isPending: false }),
}))
jest.mock('@/hooks/useTransfers', () => ({
  useMyTransfers: () => mockTransfers(),
  useTransferAction: () => ({ mutate: mockAct, isPending: false }),
}))

const render = (ui: ReactElement) => renderUi(<ToastProvider>{ui}</ToastProvider>)
const loaded = <T,>(data: T) => ({ data, isPending: false, isError: false, refetch: jest.fn() })
const http = (status: number, code?: string) => ({ response: { status, data: { code } } })

const transfer = (over: object = {}) => ({
  id: 't1',
  status: 'REQUESTED',
  direction: 'incoming',
  business: { id: 'b1', name: 'Nour', nameAr: 'صيدلية النور' },
  otherPartyPhoneMasked: '+20 10•••••678',
  previousOwnerStays: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  acceptedAt: null,
  completesAt: null,
  reason: null,
  fromClaim: false,
  ...over,
})
const show = (t: object) => {
  mockTransfers.mockReturnValue(loaded([t]))
  render(<RequestsScreen />)
}

beforeEach(() => {
  jest.clearAllMocks()
  mockClaims.mockReturnValue(loaded([]))
  mockDrafts.mockReturnValue(loaded([]))
  mockTransfers.mockReturnValue(loaded([]))
  useAuthStore.setState({ user: { id: 'u1', role: UserRole.USER, email: null, phone: '+201012345678' }, token: 't' })
})

describe('transfer cards on the requests screen', () => {
  it('a signed-up USER sees an incoming offer instead of the empty state', () => {
    show(transfer())
    expect(screen.getByText('صيدلية النور')).toBeTruthy()
    expect(screen.getByText('عايزين ينقلولك ملكية المكان')).toBeTruthy()
    expect(screen.getByText('+20 10•••••678')).toBeTruthy()
    expect(screen.getByText('المالك الحالي هيفضل مشرف على المكان بعد النقل.')).toBeTruthy()
    expect(screen.queryByText('مفيش طلبات لسه')).toBeNull()
    expect(screen.getByText('أقبل')).toBeTruthy()
    expect(screen.getByText('أعترض')).toBeTruthy()
  })

  it('says when the previous owner leaves', () => {
    show(transfer({ previousOwnerStays: false }))
    expect(screen.getByText('المالك الحالي هيخرج من المكان بعد النقل.')).toBeTruthy()
  })

  it('accept explains the 72-hour waiting period, then POSTs the accept', () => {
    show(transfer())
    fireEvent.press(screen.getByText('أقبل'))
    expect(screen.getByText(/72 ساعة/)).toBeTruthy()
    expect(mockAct).not.toHaveBeenCalled()
    fireEvent.press(screen.getAllByText('أقبل').slice(-1)[0])
    expect(mockAct).toHaveBeenCalledWith({ kind: 'accept', transfer: expect.objectContaining({ id: 't1' }) }, expect.any(Object))
  })

  it('object needs a reason and sends it', () => {
    show(transfer())
    fireEvent.press(screen.getByText('أعترض'))
    fireEvent.press(screen.getByText('ابعت الاعتراض'))
    expect(mockAct).not.toHaveBeenCalled() // no reason yet
    fireEvent.changeText(screen.getByLabelText('سبب الاعتراض'), '  مش متفق على ده  ')
    fireEvent.press(screen.getByText('ابعت الاعتراض'))
    expect(mockAct).toHaveBeenCalledWith(
      { kind: 'object', transfer: expect.objectContaining({ id: 't1' }), reason: 'مش متفق على ده' },
      expect.any(Object),
    )
  })

  it('accepted: shows the completion date and only an Object button', () => {
    show(transfer({ status: 'ACCEPTED', completesAt: '2026-12-20T09:00:00.000Z', acceptedAt: '2026-12-17T09:00:00.000Z' }))
    expect(screen.getByText(/هيتم النقل يوم/)).toBeTruthy()
    expect(screen.getByText('أعترض')).toBeTruthy()
    expect(screen.queryByText('أقبل')).toBeNull()
    expect(screen.queryByText('الغي النقل')).toBeNull()
  })

  it('disputed: under review by Hawaleak, no actions', () => {
    show(transfer({ status: 'DISPUTED', reason: 'اعتراض' }))
    expect(screen.getByText('تحت مراجعة حواليك')).toBeTruthy()
    expect(screen.queryByText('أقبل')).toBeNull()
    expect(screen.queryByText('أعترض')).toBeNull()
    expect(screen.queryByText('الغي النقل')).toBeNull()
  })

  it('outgoing requested: waiting for the recipient, with cancel (confirmed first)', () => {
    show(transfer({ direction: 'outgoing' }))
    expect(screen.getByText('مستنيين رد اللي هتنقله له')).toBeTruthy()
    expect(screen.queryByText('أقبل')).toBeNull()
    fireEvent.press(screen.getByText('الغي النقل'))
    expect(mockAct).not.toHaveBeenCalled()
    fireEvent.press(screen.getAllByText('الغي النقل').slice(-1)[0])
    expect(mockAct).toHaveBeenCalledWith({ kind: 'cancel', transfer: expect.objectContaining({ id: 't1' }) }, expect.any(Object))
  })

  it('a refused action shows the mapped Arabic message and closes the sheet', () => {
    show(transfer())
    mockAct.mockImplementation((_c, opts) => opts.onError(http(409, 'TRANSFER_CHANGED')))
    fireEvent.press(screen.getByText('أقبل'))
    fireEvent.press(screen.getAllByText('أقبل').slice(-1)[0])
    expect(screen.getByText('حالة النقل اتغيرت. حدّث الصفحة وجرّب تاني.')).toBeTruthy()
  })
})

describe('transfer wording and error mapping', () => {
  it('maps API codes to Arabic', () => {
    expect(transferError(http(409, 'TRANSFER_CLOSED'))).toBe('النقل ده خلص أو اتقفل. حدّث الصفحة.')
    expect(transferError(http(409, 'TRANSFER_CHANGED'))).toBe('حالة النقل اتغيرت. حدّث الصفحة وجرّب تاني.')
    expect(transferError(http(409, 'OWNER_CHANGED'))).toBe('مالك المكان اتغيّر. النقل ده مبقاش صالح.')
    expect(transferError(http(404))).toBe('النقل ده مش موجود أو اتقفل.')
    expect(transferError(http(400))).toBe('اكتب السبب الأول.')
    expect(transferError(http(429))).toBe('محاولات كتير. استنى شوية وجرّب تاني.')
    expect(transferError(new Error('offline'))).toBe('حصلت مشكلة. اتأكد من النت وجرّب تاني.')
  })

  it('actions per state and direction', () => {
    const t = (status: string, direction: string) => transferView(transfer({ status, direction }) as never).actions
    expect(t('REQUESTED', 'incoming')).toEqual(['accept', 'object'])
    expect(t('REQUESTED', 'outgoing')).toEqual(['cancel'])
    expect(t('ACCEPTED', 'incoming')).toEqual(['object'])
    expect(t('ACCEPTED', 'outgoing')).toEqual(['object'])
    expect(t('DISPUTED', 'incoming')).toEqual([])
  })
})
