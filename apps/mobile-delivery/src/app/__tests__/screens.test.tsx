import { JS_BUILD } from '@/lib/appVersion'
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

  it('shows the waiting state without a task', () => {
    renderThemed(<Home />)
    expect(screen.getByText('مستنيين مشوارك.')).toBeTruthy()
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

describe('home: availability', () => {
  it('«ابدأ الشغل» goes online and calls the API', async () => {
    useRiderStore.setState({ profile: { ...profile, available: false } })
    api.putAvailability.mockResolvedValue({ ...profile, available: true })
    renderThemed(<Home />)
    expect(screen.getByText('ابدأ الشغل.')).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'ابدأ الشغل' }))
    await waitFor(() => expect(api.putAvailability).toHaveBeenCalledWith(true))
    expect(useRiderStore.getState().profile?.available).toBe(true)
  })

  it('online: waiting copy and «وقّف الشغل»', async () => {
    api.putAvailability.mockResolvedValue({ ...profile, available: false })
    renderThemed(<Home />)
    expect(screen.getByText('مستنيين مشوارك.')).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'وقّف الشغل' }))
    await waitFor(() => expect(api.putAvailability).toHaveBeenCalledWith(false))
    expect(useRiderStore.getState().profile?.available).toBe(false)
  })

  it('rolls back and says so on error', async () => {
    api.putAvailability.mockRejectedValue(httpError(500))
    renderThemed(<Home />)
    fireEvent.press(screen.getByRole('button', { name: 'وقّف الشغل' }))
    await waitFor(() => expect(screen.getByText('مقدرناش نغيّر حالتك. جرّب تاني.')).toBeTruthy())
    expect(screen.getByText('مستنيين مشوارك.')).toBeTruthy()
  })

  it('says how many taps wait for the network', () => {
    useRiderStore.setState({
      queue: [
        { clientEventId: 'e1', taskId: 'x', type: 'AT_PICKUP', deviceAt: '2026-12-12T10:00:00.000Z' },
        { clientEventId: 'e2', taskId: 'x', type: 'PICKED_UP', deviceAt: '2026-12-12T10:00:00.000Z' },
      ],
    })
    renderThemed(<Home />)
    expect(screen.getByText('فيه 2 حركة مستنية النت. هتتبعت لوحدها لما يرجع.')).toBeTruthy()
  })

  it('offers a retry when the profile never loaded', async () => {
    useRiderStore.setState({ profile: null, loaded: true })
    api.fetchMe.mockRejectedValue(httpError(null))
    api.fetchActiveTask.mockRejectedValue(httpError(null))
    renderThemed(<Home />)
    expect(screen.getByText('مقدرناش نحمّل بياناتك')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'حاول تاني' })).toBeTruthy()
  })

  it('shows the suspended state without an action button', () => {
    useRiderStore.setState({ profile: { ...profile, status: 'SUSPENDED' } })
    renderThemed(<Home />)
    expect(screen.getByText('حسابك موقوف مؤقتًا')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'ابدأ الشغل' })).toBeNull()
  })

  it('shows the finished run and clears it on «تمام»', async () => {
    useRiderStore.setState({ serverTask: task({ status: 'DELIVERED', allowedNext: [] }) })
    api.fetchMe.mockResolvedValue({ ...profile })
    api.fetchActiveTask.mockResolvedValue(null)
    renderThemed(<Home />)
    expect(screen.getByText('خلّصت المشوار')).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'تمام' }))
    await waitFor(() => expect(screen.getByText('مستنيين مشوارك.')).toBeTruthy())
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
    expect(screen.getByTestId('version-footer').props.children).toBe(versionLabel('0.1.0', JS_BUILD))
    expect(screen.getByRole('button', { name: 'تسجيل الخروج' })).toBeTruthy()
  })
})

describe('run: slide steps keep a plain button', () => {
  it('AT_PICKUP: the slide is adjustable and the button beside it confirms', async () => {
    useRiderStore.setState({ serverTask: task({ status: 'AT_PICKUP', allowedNext: ['PICKED_UP'] }) })
    renderThemed(<Home />)
    expect(screen.getByRole('adjustable', { name: 'استلمت الطلب' })).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'استلمت الطلب' }))
    await waitFor(() => expect(useRiderStore.getState().queue[0]).toMatchObject({ type: 'PICKED_UP' }))
  })

  it('the slide answers the screen reader «activate» action', async () => {
    useRiderStore.setState({ serverTask: task({ status: 'AT_DROPOFF', allowedNext: ['DELIVERED', 'FAILED'] }) })
    renderThemed(<Home />)
    fireEvent(screen.getByRole('adjustable', { name: 'تم التسليم' }), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } })
    await waitFor(() => expect(useRiderStore.getState().queue[0]).toMatchObject({ type: 'DELIVERED' }))
  })

  it('«مشكلة؟» offers reasons that fill the field', async () => {
    useRiderStore.setState({ serverTask: task({ status: 'AT_DROPOFF', allowedNext: ['DELIVERED', 'FAILED'] }) })
    renderThemed(<Home />)
    fireEvent.press(screen.getByRole('button', { name: 'مشكلة؟' }))
    fireEvent.press(screen.getByRole('radio', { name: 'العميل مش موجود' }))
    fireEvent.press(screen.getByRole('button', { name: 'ابعت' }))
    await waitFor(() => expect(useRiderStore.getState().queue[0]).toMatchObject({ type: 'FAILED', reason: 'العميل مش موجود' }))
  })
})

describe('account: appearance and support', () => {
  it('switches the appearance choice', () => {
    renderThemed(<Account />)
    fireEvent.press(screen.getByRole('radio', { name: 'نهاري' }))
    expect(screen.getByRole('radio', { name: 'نهاري' }).props.accessibilityState.selected).toBe(true)
    fireEvent.press(screen.getByRole('radio', { name: 'ليلي' }))
  })
  it('says the support number is coming while none is set', () => {
    renderThemed(<Account />)
    expect(screen.getByText('رقم الدعم هيتضاف قريب.')).toBeTruthy()
  })
})
