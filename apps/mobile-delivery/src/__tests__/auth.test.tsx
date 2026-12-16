import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import type { InternalAxiosRequestConfig } from 'axios'
import { UserRole } from '@hawaleak/types'
import { ThemeProvider } from '@/theme'
import SignIn from '@/app/(auth)/sign-in'
import ChangePassword from '@/app/(password)/change-password'
import { api, logout, restoreSession, session, SIGN_IN_ERRORS } from '@/lib/auth'
import { PASSWORD_CHANGE_REQUIRED } from '@/lib/api'
import { useSessionStore } from '@/store/useSessionStore'

const mockMem = new Map<string, string>()
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockMem.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockMem.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockMem.delete(k)),
}))
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '0.1.0' } } }))

type Reply = { status: number; data?: unknown } | 'network'
let calls: InternalAxiosRequestConfig[] = []
let replies: Record<string, Reply> = {}

const issued = {
  accessToken: 'acc',
  refreshToken: 'ref',
  user: { id: 'u1', role: UserRole.USER, email: null, phone: '01000000000' },
}
const profile = { displayName: 'أحمد', status: 'ACTIVE', available: false, availableChangedAt: null, mustChangePassword: false }

beforeEach(async () => {
  mockMem.clear()
  calls = []
  replies = {
    'POST /rider/auth/login': { status: 200, data: { data: { ...issued, mustChangePassword: false } } },
    'GET /rider/me': { status: 200, data: { data: profile } },
    'POST /auth/logout': { status: 204 },
  }
  await session.signOut()
  useSessionStore.setState({ status: 'signedOut', notice: null, updateRequired: false, mustChangePassword: false })
  api.defaults.adapter = async (config) => {
    calls.push(config)
    const reply = replies[`${config.method?.toUpperCase()} ${config.url}`] ?? { status: 404 }
    if (reply === 'network') throw Object.assign(new Error('Network Error'), { isAxiosError: true, config })
    const response = { status: reply.status, data: reply.data, statusText: '', headers: {}, config }
    if (reply.status >= 400) throw Object.assign(new Error(`HTTP ${reply.status}`), { isAxiosError: true, config, response })
    return response
  }
})

const renderThemed = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>)
const fillSignIn = (phone = '٠١٠٠٠٠٠٠٠٠٠', password = 'secret123') => {
  fireEvent.changeText(screen.getByLabelText('رقم الموبايل'), phone)
  fireEvent.changeText(screen.getByLabelText('كلمة السر'), password)
  fireEvent.press(screen.getByRole('button', { name: 'تسجيل الدخول' }))
}

describe('sign-in', () => {
  it('posts to /rider/auth/login with Latin digits and the refresh header, then signs in', async () => {
    renderThemed(<SignIn />)
    fillSignIn()
    await waitFor(() => expect(useSessionStore.getState().status).toBe('signedIn'))
    const login = calls.find((c) => c.url === '/rider/auth/login')!
    expect(JSON.parse(login.data)).toEqual({ phone: '01000000000', password: 'secret123' })
    expect(login.headers.get('X-Client-Supports')).toBe('refresh')
    expect(login.headers.get('X-Client-App')).toBe('delivery')
    expect(useSessionStore.getState().mustChangePassword).toBe(false)
  })

  it.each([
    [401, 'credentials'],
    [429, 'throttled'],
    [426, 'update'],
    [500, 'unknown'],
  ] as const)('shows the Arabic message for %s', async (status, key) => {
    replies['POST /rider/auth/login'] = { status }
    renderThemed(<SignIn />)
    fillSignIn()
    await waitFor(() => expect(screen.getByText(SIGN_IN_ERRORS[key])).toBeTruthy())
    expect(useSessionStore.getState().status).toBe('signedOut')
  })

  it('shows the offline message', async () => {
    replies['POST /rider/auth/login'] = 'network'
    renderThemed(<SignIn />)
    fillSignIn()
    await waitFor(() => expect(screen.getByText(SIGN_IN_ERRORS.network)).toBeTruthy())
  })

  it('shows the contact-admin help text', () => {
    renderThemed(<SignIn />)
    expect(screen.getByText(/تواصل مع الإدارة/)).toBeTruthy()
  })
})

describe('must change password', () => {
  it('sign-in with mustChangePassword raises the gate', async () => {
    replies['POST /rider/auth/login'] = { status: 200, data: { data: { ...issued, mustChangePassword: true } } }
    renderThemed(<SignIn />)
    fillSignIn()
    await waitFor(() => expect(useSessionStore.getState().status).toBe('signedIn'))
    expect(useSessionStore.getState().mustChangePassword).toBe(true)
  })

  it('a stored session routes to the gate after restore (GET /rider/me)', async () => {
    await session.signIn(issued)
    replies['GET /rider/me'] = { status: 200, data: { data: { ...profile, mustChangePassword: true } } }
    await restoreSession()
    expect(useSessionStore.getState()).toMatchObject({ status: 'signedIn', mustChangePassword: true })
  })

  it('any 403 PASSWORD_CHANGE_REQUIRED raises the gate', async () => {
    await session.signIn(issued)
    replies['GET /rider/tasks/active'] = { status: 403, data: { code: PASSWORD_CHANGE_REQUIRED } }
    await api.get('/rider/tasks/active').catch(() => undefined)
    expect(useSessionStore.getState().mustChangePassword).toBe(true)
  })

  it('validates length and confirmation before calling the API', () => {
    renderThemed(<ChangePassword />)
    fireEvent.changeText(screen.getByLabelText('كلمة السر الحالية'), 'old-pass')
    fireEvent.changeText(screen.getByLabelText('كلمة السر الجديدة'), 'short')
    fireEvent.changeText(screen.getByLabelText('تأكيد كلمة السر الجديدة'), 'short')
    fireEvent.press(screen.getByRole('button', { name: 'حفظ' }))
    expect(screen.getByText('كلمة السر لازم تكون من 8 لـ 72 حرف.')).toBeTruthy()
    fireEvent.changeText(screen.getByLabelText('كلمة السر الجديدة'), 'longenough1')
    fireEvent.press(screen.getByRole('button', { name: 'حفظ' }))
    expect(screen.getByText('كلمتا السر الجديدتان مش متطابقتين.')).toBeTruthy()
    expect(calls.find((c) => c.url === '/rider/auth/password')).toBeUndefined()
  })

  it('a successful change clears the gate', async () => {
    useSessionStore.setState({ status: 'signedIn', mustChangePassword: true })
    replies['POST /rider/auth/password'] = { status: 200, data: { data: { mustChangePassword: false } } }
    renderThemed(<ChangePassword />)
    fireEvent.changeText(screen.getByLabelText('كلمة السر الحالية'), 'old-pass')
    fireEvent.changeText(screen.getByLabelText('كلمة السر الجديدة'), 'longenough1')
    fireEvent.changeText(screen.getByLabelText('تأكيد كلمة السر الجديدة'), 'longenough1')
    fireEvent.press(screen.getByRole('button', { name: 'حفظ' }))
    await waitFor(() => expect(useSessionStore.getState().mustChangePassword).toBe(false))
    expect(JSON.parse(calls.find((c) => c.url === '/rider/auth/password')!.data)).toEqual({
      currentPassword: 'old-pass',
      newPassword: 'longenough1',
    })
  })

  it('shows the wrong-current-password error', async () => {
    useSessionStore.setState({ status: 'signedIn', mustChangePassword: true })
    replies['POST /rider/auth/password'] = { status: 400, data: { message: 'Current password is wrong' } }
    renderThemed(<ChangePassword />)
    fireEvent.changeText(screen.getByLabelText('كلمة السر الحالية'), 'bad')
    fireEvent.changeText(screen.getByLabelText('كلمة السر الجديدة'), 'longenough1')
    fireEvent.changeText(screen.getByLabelText('تأكيد كلمة السر الجديدة'), 'longenough1')
    fireEvent.press(screen.getByRole('button', { name: 'حفظ' }))
    await waitFor(() => expect(screen.getByText('كلمة السر الحالية غير صحيحة.')).toBeTruthy())
    expect(useSessionStore.getState().mustChangePassword).toBe(true)
  })
})

describe('sign-out', () => {
  it('calls /auth/logout best effort and forgets the session', async () => {
    await session.signIn(issued)
    await logout()
    expect(calls.some((c) => c.url === '/auth/logout')).toBe(true)
    expect(session.getState().status).toBe('signedOut')
    expect(mockMem.size).toBe(0)
  })
})
