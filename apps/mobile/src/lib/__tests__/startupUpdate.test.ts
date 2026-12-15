import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Updates from 'expo-updates'
import {
  CHECK_TIMEOUT_MS,
  FETCH_TIMEOUT_MS,
  PENDING_KEY,
  SETTLE_MS,
  runStartupUpdate,
  withTimeout,
} from '../startupUpdate'

jest.mock('expo-updates', () => ({
  isEnabled: true,
  updateId: 'running-1',
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
}))

const U = Updates as jest.Mocked<typeof Updates>
const never = () => new Promise<never>(() => {})

async function run(isPending = false) {
  const phases: string[] = []
  const p = runStartupUpdate({ isPending: () => isPending, onPhase: (x) => phases.push(x) })
  await jest.advanceTimersByTimeAsync(CHECK_TIMEOUT_MS + FETCH_TIMEOUT_MS + SETTLE_MS + 10)
  await p
  return phases
}

beforeEach(async () => {
  jest.useFakeTimers()
  jest.clearAllMocks()
  await AsyncStorage.clear()
  ;(global as unknown as { __DEV__: boolean }).__DEV__ = false
  Object.assign(U, { isEnabled: true })
  U.checkForUpdateAsync.mockResolvedValue({ isAvailable: true } as never)
  U.fetchUpdateAsync.mockResolvedValue({ isNew: true } as never)
  U.reloadAsync.mockResolvedValue(undefined)
})
afterEach(() => jest.useRealTimers())

describe('withTimeout', () => {
  it('rejects when too slow and passes values through', async () => {
    await expect(withTimeout(Promise.resolve(1), 10)).resolves.toBe(1)
    const slow = withTimeout(never(), 10)
    const assertion = expect(slow).rejects.toThrow('timeout')
    await jest.advanceTimersByTimeAsync(11)
    await assertion
  })
})

describe('runStartupUpdate', () => {
  it('downloads, applies and reloads when an update exists', async () => {
    expect(await run()).toEqual(['downloading', 'applying'])
    expect(U.fetchUpdateAsync).toHaveBeenCalledTimes(1)
    expect(U.reloadAsync).toHaveBeenCalledTimes(1)
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('running-1')
  })

  it('goes straight to applying when the native check already downloaded it', async () => {
    expect(await run(true)).toEqual(['applying'])
    expect(U.checkForUpdateAsync).not.toHaveBeenCalled()
    expect(U.fetchUpdateAsync).not.toHaveBeenCalled()
    expect(U.reloadAsync).toHaveBeenCalledTimes(1)
  })

  it('opens the app when there is no update', async () => {
    U.checkForUpdateAsync.mockResolvedValue({ isAvailable: false } as never)
    expect(await run()).toEqual(['done'])
    expect(U.reloadAsync).not.toHaveBeenCalled()
  })

  it('opens the app when the check errors or times out', async () => {
    U.checkForUpdateAsync.mockRejectedValueOnce(new Error('offline'))
    expect(await run()).toEqual(['done'])
    U.checkForUpdateAsync.mockReturnValueOnce(never())
    expect(await run()).toEqual(['done'])
    expect(U.reloadAsync).not.toHaveBeenCalled()
  })

  it('opens the app when the download times out', async () => {
    U.fetchUpdateAsync.mockReturnValue(never())
    expect(await run()).toEqual(['downloading', 'done'])
    expect(U.reloadAsync).not.toHaveBeenCalled()
  })

  it('opens the app when the reload fails, and clears the mark', async () => {
    U.reloadAsync.mockRejectedValue(new Error('boom'))
    expect(await run()).toEqual(['downloading', 'applying', 'done'])
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull()
  })

  it('loop guard: after an unlanded reload it downloads but does not reload', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'running-1')
    expect(await run()).toEqual(['done'])
    expect(U.fetchUpdateAsync).toHaveBeenCalledTimes(1)
    expect(U.reloadAsync).not.toHaveBeenCalled()
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBe('running-1')
  })

  it('loop guard clears once a different update is running', async () => {
    await AsyncStorage.setItem(PENDING_KEY, 'older')
    expect(await run()).toEqual(['downloading', 'applying'])
    expect(U.reloadAsync).toHaveBeenCalledTimes(1)
  })

  it('skips everything in dev or without expo-updates', async () => {
    ;(global as unknown as { __DEV__: boolean }).__DEV__ = true
    expect(await run()).toEqual(['done'])
    ;(global as unknown as { __DEV__: boolean }).__DEV__ = false
    Object.assign(U, { isEnabled: false })
    expect(await run()).toEqual(['done'])
    expect(U.checkForUpdateAsync).not.toHaveBeenCalled()
  })
})
