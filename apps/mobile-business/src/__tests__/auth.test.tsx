import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import type { InternalAxiosRequestConfig } from 'axios'
import { UserRole } from '@hawaleak/types'
import { ThemeProvider } from '@/theme'
import SignIn, { FORGOT_PASSWORD_MESSAGE } from '@/app/(auth)/sign-in'
import {
  api,
  logout,
  restoreSession,
  session,
  SIGN_IN_ERRORS,
  NO_BUSINESS_MESSAGE,
} from '@/lib/auth'
import { useSessionStore } from '@/store/useSessionStore'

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

type Reply = { status: number; data?: unknown } | 'network'
let calls: InternalAxiosRequestConfig[] = []
let replies: Record<string, Reply> = {}

const issued = {
  accessToken: 'acc',
  refreshToken: 'ref',
  user: {
    id: 'u1',
    role: UserRole.PLACE_OWNER,
    email: null,
    phone: '01000000000',
  },
}
const ok = (data: unknown): Reply => ({ status: 200, data })

beforeEach(async () => {
  mockMem.clear()
  calls = []
  replies = {
    'POST /auth/owner/login': ok({ data: issued }),
    'GET /me/businesses': ok({ items: [{ membershipId: 'm1' }] }),
    'POST /auth/logout': { status: 204 },
  }
  await session.signOut()
  useSessionStore.setState({
    status: 'signedOut',
    notice: null,
    updateRequired: false,
  })
  api.defaults.adapter = async (config) => {
    calls.push(config)
    const reply = replies[`${config.method?.toUpperCase()} ${config.url}`] ?? {
      status: 404,
    }
    if (reply === 'network')
      throw Object.assign(new Error('Network Error'), {
        isAxiosError: true,
        config,
      })
    const response = {
      status: reply.status,
      data: reply.data,
      statusText: '',
      headers: {},
      config,
    }
    if (reply.status >= 400) {
      throw Object.assign(new Error(`HTTP ${reply.status}`), {
        isAxiosError: true,
        config,
        response,
      })
    }
    return response
  }
})

const wrap = () =>
  render(
    <ThemeProvider>
      <SignIn />
    </ThemeProvider>,
  )

async function submit(phone = '01000000000', password = 'secret') {
  wrap()
  fireEvent.changeText(screen.getByLabelText('رقم الموبايل'), phone)
  fireEvent.changeText(screen.getByLabelText('كلمة السر'), password)
  fireEvent.press(screen.getByRole('button', { name: 'تسجيل الدخول' }))
}

describe('sign-in', () => {
  it('is disabled until both fields are filled', () => {
    wrap()
    expect(
      screen.getByRole('button', { name: 'تسجيل الدخول' }).props
        .accessibilityState.disabled,
    ).toBe(true)
    expect(screen.queryByText('معاينة التطبيق (تطوير)')).toBeNull()
  })

  it('sends the payload and the business client headers, then signs in', async () => {
    await submit('٠١٠٠٠٠٠٠٠٠٠', 'secret')
    await waitFor(() =>
      expect(useSessionStore.getState().status).toBe('signedIn'),
    )
    const login = calls[0]
    expect(login.url).toBe('/auth/owner/login')
    expect(JSON.parse(login.data)).toEqual({
      phone: '01000000000',
      password: 'secret',
    })
    expect(login.headers['X-Client-App']).toBe('business')
    expect(login.headers['X-Client-Supports']).toContain('categories')
    expect(login.headers['X-Client-Supports']).toContain('refresh')
    expect(login.headers['X-App-Version']).toMatch(/^0\.1\.0\+\d+$/)
    const me = calls[1]
    expect(me.url).toBe('/me/businesses')
    expect(me.headers.Authorization).toBe('Bearer acc')
    expect(mockMem.get('hawaleak_business_access')).toBe('acc')
  })

  const failures: [string, Reply, keyof typeof SIGN_IN_ERRORS][] = [
    ['wrong credentials (401)', { status: 401 }, 'credentials'],
    ['not an owner account (403)', { status: 403 }, 'notOwner'],
    ['throttled (429)', { status: 429 }, 'throttled'],
    ['network', 'network', 'network'],
  ]
  it.each(failures)(
    'shows the Arabic message for %s',
    async (_n, reply, key) => {
      replies['POST /auth/owner/login'] = reply
      await submit()
      expect(await screen.findByText(SIGN_IN_ERRORS[key])).toBeTruthy()
      expect(useSessionStore.getState().status).toBe('signedOut')
      expect(mockMem.size).toBe(0)
    },
  )

  it('zero memberships: no session kept, server session ended, notice shown', async () => {
    replies['GET /me/businesses'] = ok({ items: [] })
    await submit()
    expect(await screen.findByText(NO_BUSINESS_MESSAGE)).toBeTruthy()
    expect(NO_BUSINESS_MESSAGE).toContain('أنا صاحب مكان')
    expect(useSessionStore.getState().status).toBe('signedOut')
    expect(mockMem.size).toBe(0)
    const logoutCall = calls.find((c) => c.url === '/auth/logout')
    expect(logoutCall?.headers.Authorization).toBe('Bearer acc')
  })

  it('a plain USER (403 on /me/businesses) is treated as having no business', async () => {
    replies['GET /me/businesses'] = { status: 403 }
    await submit()
    expect(await screen.findByText(NO_BUSINESS_MESSAGE)).toBeTruthy()
    expect(mockMem.size).toBe(0)
  })

  it('forgot password points to WhatsApp support', () => {
    wrap()
    fireEvent.press(screen.getByRole('button', { name: 'نسيت كلمة السر؟' }))
    expect(screen.getByText(FORGOT_PASSWORD_MESSAGE)).toBeTruthy()
    expect(FORGOT_PASSWORD_MESSAGE).toContain('واتساب')
  })

  it('an expired session shows a short notice', () => {
    useSessionStore.setState({ notice: 'expired' })
    wrap()
    expect(screen.getByText('انتهت جلستك. سجّل الدخول تاني.')).toBeTruthy()
  })
})

describe('session', () => {
  it('restore(): a stored session routes into the app', async () => {
    mockMem.set('hawaleak_business_access', 'acc')
    mockMem.set('hawaleak_business_refresh', 'ref')
    mockMem.set('hawaleak_business_meta', JSON.stringify({ user: issued.user }))
    useSessionStore.setState({ status: 'restoring' })
    await restoreSession()
    expect(useSessionStore.getState().status).toBe('signedIn')
  })

  it('restore(): nothing stored routes to sign-in', async () => {
    useSessionStore.setState({ status: 'restoring' })
    await restoreSession()
    expect(useSessionStore.getState().status).toBe('signedOut')
  })

  it('sign-out calls /auth/logout then clears the session', async () => {
    await session.signIn(issued)
    await logout()
    expect(calls.map((c) => c.url)).toEqual(['/auth/logout'])
    expect(calls[0].headers.Authorization).toBe('Bearer acc')
    expect(useSessionStore.getState().status).toBe('signedOut')
    expect(mockMem.size).toBe(0)
  })

  it('sign-out still clears when the server is unreachable', async () => {
    await session.signIn(issued)
    replies['POST /auth/logout'] = 'network'
    await logout()
    expect(useSessionStore.getState().status).toBe('signedOut')
    expect(mockMem.size).toBe(0)
  })

  it('a refused refresh sends the owner back to sign-in with the expired notice', async () => {
    await session.signIn(issued)
    replies['GET /owner/places'] = { status: 401 }
    replies['POST /auth/refresh'] = { status: 401 }
    await expect(api.get('/owner/places')).rejects.toBeTruthy()
    expect(useSessionStore.getState()).toMatchObject({
      status: 'signedOut',
      notice: 'expired',
    })
    expect(mockMem.size).toBe(0)
  })
})
