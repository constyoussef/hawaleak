import { act, fireEvent, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { ToastProvider } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { fakeBackend } from '@/lib/ai/__tests__/fixtures'
import {
  setAiBackendForTests,
  useAiWorkspaceStore,
} from '@/store/useAiWorkspaceStore'
import { useAreaStore } from '@/store/useAreaStore'
import { useAuthStore } from '@/store/useAuthStore'
import AiRoute from '../index'
import AiSignInScreen from '../sign-in'
import { resetEntriesForTests } from '@/lib/ai/entries'

const mockRedirect = jest.fn()
const mockPush = jest.fn()
const mockReplace = jest.fn()
let mockParams: Record<string, string> = {}
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: unknown }) => {
    mockRedirect(href)
    return null
  },
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: jest.fn(),
    canGoBack: () => false,
    navigate: jest.fn(),
  }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, []),
}))

let mockAccess = { flagOn: true, loading: false, signedIn: true }
jest.mock('@/hooks/useAiAccess', () => ({ useAiAccess: () => mockAccess }))

const mockResolve = jest.fn()
jest.mock('@/lib/ai/locationContext', () => ({
  resolveLocationContext: () => mockResolve(),
  requestDeviceLocation: jest.fn(),
}))

const mockSignUp = jest.fn()
const mockSignIn = jest.fn()
jest.mock('@/lib/ownerAccount', () => ({
  signUpOwner: (...a: unknown[]) => mockSignUp(...a),
  signInOwner: (...a: unknown[]) => mockSignIn(...a),
}))
jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async () => undefined),
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
}))

const wrap = (ui: React.ReactElement) =>
  renderUi(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
      }
    >
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  )

let backend: ReturnType<typeof fakeBackend>
beforeEach(() => {
  resetEntriesForTests()
  backend = fakeBackend()
  setAiBackendForTests(backend)
  useAiWorkspaceStore.getState().reset()
  useAuthStore.setState({
    token: 'tok',
    hydrated: true,
    user: null,
    refreshToken: null,
  })
  useAreaStore.setState({ slug: null, start: null })
  mockAccess = { flagOn: true, loading: false, signedIn: true }
  mockParams = {}
  mockResolve
    .mockReset()
    .mockResolvedValue({ mode: 'area', areaSlug: 'faqous' })
  ;[mockRedirect, mockPush, mockReplace, mockSignUp, mockSignIn].forEach((m) =>
    m.mockReset(),
  )
})

const flush = () =>
  act(async () => void (await new Promise((r) => setTimeout(r, 0))))

describe('/ai gating', () => {
  it('renders nothing and redirects nowhere while the flag or the session is still loading', () => {
    mockAccess = { flagOn: false, loading: true, signedIn: false }
    wrap(<AiRoute />)
    expect(mockRedirect).not.toHaveBeenCalled()
  })

  it('goes away when the API has the assistant off, in dev and production alike', () => {
    mockAccess = { flagOn: false, loading: false, signedIn: true }
    wrap(<AiRoute />)
    expect(mockRedirect).toHaveBeenCalledWith('/')
  })

  it('sends a signed-out person to the sign-in sheet (keeping the question) and makes no AI call', async () => {
    mockAccess = { flagOn: true, loading: false, signedIn: false }
    useAuthStore.setState({ token: null })
    mockParams = { q: 'دوا بنادول' }
    wrap(<AiRoute />)
    await flush()
    expect(mockRedirect).toHaveBeenCalledWith({
      pathname: '/ai/sign-in',
      params: { q: 'دوا بنادول' },
    })
    expect(backend.createConversation).not.toHaveBeenCalled()
    expect(backend.opened).toHaveLength(0)
    expect(backend.getConversation).not.toHaveBeenCalled()
  })

  it('signed in: shows the workspace, and ?q= starts a conversation with the real backend', async () => {
    mockParams = { q: 'صيدلية' }
    const { getByLabelText } = wrap(<AiRoute />)
    expect(getByLabelText(ai.composer.placeholder)).toBeTruthy()
    await flush()
    expect(backend.createConversation).toHaveBeenCalledTimes(1)
    expect(backend.opened[0]).toMatchObject({
      text: 'صيدلية',
      location: { mode: 'area', areaSlug: 'faqous' },
    })
  })
})

describe('entry handling', () => {
  it('a remount with the same ?q= entry never sends twice (simulator bug, 2026-12-17)', async () => {
    useAreaStore.setState({ slug: 'faqous', start: null })
    mockParams = { q: 'أنت مين؟', t: '1' }
    const first = wrap(<AiRoute />)
    await flush()
    first.unmount()
    wrap(<AiRoute />)
    await flush()
    expect(backend.opened).toHaveLength(1)
    expect(backend.cancelRun).not.toHaveBeenCalled()
  })

  it('a new tap (new t) with the same words starts a new run', async () => {
    useAreaStore.setState({ slug: 'faqous', start: null })
    mockParams = { q: 'صيدلية', t: '1' }
    const first = wrap(<AiRoute />)
    await flush()
    first.unmount()
    mockParams = { q: 'صيدلية', t: '2' }
    wrap(<AiRoute />)
    await flush()
    expect(backend.opened).toHaveLength(2)
  })
})

describe('location denied or unavailable', () => {
  it('shows the area picker choice instead of guessing, and sends nothing until one is chosen', async () => {
    mockResolve.mockResolvedValue(null)
    mockParams = { q: 'صيدلية' }
    const { getByText, queryByText, getByTestId } = wrap(<AiRoute />)
    await flush()
    expect(getByTestId('ai-location-gate')).toBeTruthy()
    expect(backend.opened).toHaveLength(0)

    fireEvent.press(getByText(ai.clarify.chooseArea))
    expect(mockPush).toHaveBeenCalledWith('/areas')

    // back from the picker with an area chosen: the held words go out with it
    await act(async () => {
      useAreaStore.getState().choose('faqous')
      useAiWorkspaceStore.getState().continueAfterArea()
    })
    await flush()
    expect(backend.opened[0]).toMatchObject({
      text: 'صيدلية',
      location: { mode: 'area', areaSlug: 'faqous' },
    })
    expect(queryByText(ai.gate.title)).toBeNull()
  })

  it('skipping sends `none`', async () => {
    mockResolve.mockResolvedValue(null)
    mockParams = { q: 'x' }
    const { getByText } = wrap(<AiRoute />)
    await flush()
    fireEvent.press(getByText(ai.gate.skip))
    await flush()
    expect(backend.opened[0]!.location).toEqual({ mode: 'none' })
  })
})

describe('sign-in sheet', () => {
  const fill = (
    api: ReturnType<typeof wrap>,
    phone: string,
    password: string,
    confirm?: string,
  ) => {
    fireEvent.changeText(api.getByPlaceholderText('01012345678'), phone)
    fireEvent.changeText(api.getByLabelText(ai.signIn.password), password)
    if (confirm !== undefined)
      fireEvent.changeText(api.getByLabelText(ai.signIn.confirm), confirm)
  }
  const session = {
    accessToken: 'a.b.c',
    refreshToken: 'r',
    user: { id: 'u1', role: 'USER', email: null, phone: '01012345678' },
  }

  beforeEach(() => useAuthStore.setState({ token: null, user: null }))

  it('signs up with phone and password, stores the session, then continues to /ai with the question', async () => {
    mockSignUp.mockResolvedValue(session)
    mockParams = { q: 'دوا' }
    const api = wrap(<AiSignInScreen />)
    fill(api, '01012345678', 'secret123', 'secret123')
    fireEvent.press(api.getByText(ai.signIn.submitSignup))
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: '/ai',
        params: expect.objectContaining({ q: 'دوا' }),
      }),
    )
    expect(mockSignUp).toHaveBeenCalledWith('01012345678', 'secret123')
    expect(useAuthStore.getState().token).toBe('a.b.c')
    expect(backend.createConversation).not.toHaveBeenCalled() // signing in makes no AI call
  })

  it('does not enable sign-up until the passwords match and are long enough', () => {
    const api = wrap(<AiSignInScreen />)
    fill(api, '01012345678', 'short', 'short')
    fireEvent.press(api.getByText(ai.signIn.submitSignup))
    fill(api, '01012345678', 'secret123', 'different1')
    expect(api.getByText(ai.signIn.mismatch)).toBeTruthy()
    fireEvent.press(api.getByText(ai.signIn.submitSignup))
    expect(mockSignUp).not.toHaveBeenCalled()
  })

  it('has a sign-in mode for people who already have an account', async () => {
    mockSignIn.mockResolvedValue(session)
    const api = wrap(<AiSignInScreen />)
    fireEvent.press(api.getByText(ai.signIn.login))
    fill(api, '01012345678', 'secret123')
    fireEvent.press(api.getByText(ai.signIn.submitLogin))
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: '/ai',
        params: undefined,
      }),
    )
    expect(mockSignIn).toHaveBeenCalledWith('01012345678', 'secret123')
  })

  it('shows the API refusal in words and stays signed out', async () => {
    mockSignIn.mockRejectedValue({ response: { status: 401, data: {} } })
    const api = wrap(<AiSignInScreen />)
    fireEvent.press(api.getByText(ai.signIn.login))
    fill(api, '01012345678', 'wrongpass')
    fireEvent.press(api.getByText(ai.signIn.submitLogin))
    await waitFor(() =>
      expect(api.getByText('الرقم أو كلمة السر غلط')).toBeTruthy(),
    )
    expect(useAuthStore.getState().token).toBeNull()
    expect(mockReplace).not.toHaveBeenCalled()
  })
})
