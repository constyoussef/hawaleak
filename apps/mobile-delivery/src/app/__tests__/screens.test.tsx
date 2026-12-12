import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import type { ReactElement } from 'react'
import { Linking } from 'react-native'
import { ThemeProvider } from '@/theme'
import { useRiderStore } from '@/store/useRiderStore'
import { versionLabel } from '@/lib/appVersion'
import { directionsUrl, mapTarget } from '@/lib/maps'
import * as riderApi from '@/lib/riderApi'
import { httpError, task } from '@/__tests__/helpers'
import Home from '../(app)/index'
import History from '../(app)/history'
import Account from '../(app)/account'

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '0.1.0' } } }))
jest.mock('expo-secure-store', () => ({}))
jest.mock('@/lib/riderApi')
const api = riderApi as jest.Mocked<typeof riderApi>

const renderThemed = (ui: ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>)
const profile = { displayName: 'أحمد', status: 'ACTIVE', available: true, availableChangedAt: null, mustChangePassword: false } as const

beforeEach(async () => {
  Object.values(api).forEach((f) => typeof f === 'function' && (f as jest.Mock).mockReset())
  await useRiderStore.getState().clear()
  useRiderStore.setState({ profile: { ...profile } })
  api.postTaskEvent.mockRejectedValue(httpError(null))
})

const STEPS = [
  { status: 'ASSIGNED', label: 'وصلت للمحل', next: ['AT_PICKUP'] },
  { status: 'AT_PICKUP', label: 'استلمت الطلب', next: ['PICKED_UP'] },
  { status: 'PICKED_UP', label: 'وصلت للعميل', next: ['AT_DROPOFF'] },
] as const

describe('home: next-action button', () => {
  it.each(STEPS)('$status shows only «$label», never «مشكلة؟»', ({ status, label, next }) => {
    useRiderStore.setState({ serverTask: task({ status, allowedNext: [...next] }) })
    renderThemed(<Home />)
    expect(screen.getByRole('button', { name: label })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'مشكلة؟' })).toBeNull()
    expect(screen.getByText('صيدلية النور')).toBeTruthy()
    expect(screen.getByText('عمارة ٥ الدور ٢')).toBeTruthy()
  })

  it('AT_DROPOFF shows «تم التسليم» and «مشكلة؟»', () => {
    useRiderStore.setState({ serverTask: task({ status: 'AT_DROPOFF', allowedNext: ['DELIVERED', 'FAILED'] }) })
    renderThemed(<Home />)
    expect(screen.getByRole('button', { name: 'تم التسليم' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'مشكلة؟' })).toBeTruthy()
  })

  it('tapping applies the next step at once and shows the offline note', async () => {
    useRiderStore.setState({ serverTask: task() })
    renderThemed(<Home />)
    fireEvent.press(screen.getByRole('button', { name: 'وصلت للمحل' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'استلمت الطلب' })).toBeTruthy())
    expect(screen.getByText('هيتبعت لما النت يرجع')).toBeTruthy()
  })

  it('«مشكلة؟» needs a reason before it sends', async () => {
    useRiderStore.setState({ serverTask: task({ status: 'AT_DROPOFF', allowedNext: ['DELIVERED', 'FAILED'] }) })
    renderThemed(<Home />)
    fireEvent.press(screen.getByRole('button', { name: 'مشكلة؟' }))
    expect(screen.getByRole('button', { name: 'ابعت' }).props.accessibilityState.disabled).toBe(true)
    fireEvent.changeText(screen.getByLabelText('السبب'), 'العميل مش موجود')
    fireEvent.press(screen.getByRole('button', { name: 'ابعت' }))
    await waitFor(() => expect(useRiderStore.getState().queue[0]).toMatchObject({ type: 'FAILED', reason: 'العميل مش موجود' }))
  })

  it('shows the empty state without a task', () => {
    renderThemed(<Home />)
    expect(screen.getByText('مفيش مهمة معاك دلوقتي')).toBeTruthy()
  })

  it('«افتح الخريطة» hands off through Linking (pickup first)', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    useRiderStore.setState({ serverTask: task() })
    renderThemed(<Home />)
    fireEvent.press(screen.getByRole('button', { name: 'افتح الخريطة' }))
    expect(open).toHaveBeenCalledWith(expect.stringContaining('30.1,31.2'))
  })

  it('tap to call the pickup phone', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    useRiderStore.setState({ serverTask: task() })
    renderThemed(<Home />)
    fireEvent.press(screen.getByText('0101234567'))
    expect(open).toHaveBeenCalledWith('tel:0101234567')
  })
})

describe('maps', () => {
  it('targets the pickup before PICKED_UP and the drop-off after', () => {
    expect(mapTarget(task({ status: 'AT_PICKUP' }))).toEqual({ lat: 30.1, lng: 31.2 })
    expect(mapTarget(task({ status: 'PICKED_UP' }))).toEqual({ lat: 30.2, lng: 31.3 })
    expect(mapTarget(task({ status: 'AT_DROPOFF' }))).toEqual({ lat: 30.2, lng: 31.3 })
  })
  it('builds Apple and Google URLs', () => {
    expect(directionsUrl({ lat: 1, lng: 2 }, 'ios')).toContain('maps.apple.com/?daddr=1,2')
    expect(directionsUrl({ lat: 1, lng: 2 }, 'android')).toBe('https://www.google.com/maps/dir/?api=1&destination=1,2')
  })
})

describe('home: availability toggle', () => {
  it('flips and calls the API', async () => {
    api.putAvailability.mockResolvedValue({ ...profile, available: false })
    renderThemed(<Home />)
    fireEvent(screen.getByRole('switch', { name: 'متاح لاستلام الطلبات' }), 'valueChange', false)
    await waitFor(() => expect(api.putAvailability).toHaveBeenCalledWith(false))
    expect(useRiderStore.getState().profile?.available).toBe(false)
  })

  it('rolls back and says so on error', async () => {
    api.putAvailability.mockRejectedValue(httpError(500))
    renderThemed(<Home />)
    fireEvent(screen.getByRole('switch', { name: 'متاح لاستلام الطلبات' }), 'valueChange', false)
    await waitFor(() => expect(screen.getByText('مقدرناش نغيّر حالتك. جرّب تاني.')).toBeTruthy())
    expect(screen.getByRole('switch', { name: 'متاح لاستلام الطلبات' }).props.accessibilityState.checked).toBe(true)
  })
})

describe('history', () => {
  it('lists finished tasks and pages', async () => {
    api.fetchHistory
      .mockResolvedValueOnce({ items: [task({ id: 'a', status: 'DELIVERED' })], total: 2, page: 1, pageSize: 20 })
      .mockResolvedValueOnce({ items: [task({ id: 'b', status: 'FAILED', failReason: 'رفض' })], total: 2, page: 2, pageSize: 20 })
    renderThemed(<History />)
    await waitFor(() => expect(screen.getByText('تم التسليم')).toBeTruthy())
    fireEvent.press(screen.getByRole('button', { name: 'عرض المزيد' }))
    await waitFor(() => expect(screen.getByText('مشكلة في التسليم')).toBeTruthy())
    expect(api.fetchHistory).toHaveBeenLastCalledWith(2, 20)
    expect(screen.queryByRole('button', { name: 'عرض المزيد' })).toBeNull()
  })

  it('shows an empty state', async () => {
    api.fetchHistory.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 })
    renderThemed(<History />)
    await waitFor(() => expect(screen.getByText('طلباتك اللي وصلتها هتظهر هنا')).toBeTruthy())
  })
})

describe('account', () => {
  it('shows the name and the version footer', () => {
    renderThemed(<Account />)
    expect(screen.getByText('أحمد')).toBeTruthy()
    expect(screen.getByTestId('version-footer').props.children).toBe(versionLabel('0.1.0', 1))
    expect(screen.getByRole('button', { name: 'تسجيل الخروج' })).toBeTruthy()
  })
})
