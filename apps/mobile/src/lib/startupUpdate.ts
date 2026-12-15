import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Updates from 'expo-updates'

/** How long the launch waits for the update check before opening the app. */
export const CHECK_TIMEOUT_MS = 6000
/** How long the download may take before the app opens on the current version. */
export const FETCH_TIMEOUT_MS = 20000
/** Pause before reloading: reloading inside the first launch effect crashed the app once. */
export const SETTLE_MS = 300

/** Written just before a reload, with the update that was running then. */
export const PENDING_KEY = 'hawaleak-ota-reload-pending'

export type StartupUpdatePhase = 'checking' | 'downloading' | 'applying' | 'done'

/** Rejects when `promise` has not settled after `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

const runningId = () => Updates.updateId ?? 'embedded'

/** Auto-reload is for release builds with expo-updates only (never dev or Expo Go). */
export const updatesUsable = () => !__DEV__ && Updates.isEnabled

/**
 * Loop guard. A mark left by a reload whose update is still not the running
 * one means the reload did not land: stop reloading by ourselves on this phone
 * (the mark stays, so every later launch skips it too) until an update does
 * become the running one, which clears the mark.
 */
export async function reloadAllowed(): Promise<boolean> {
  try {
    const mark = await AsyncStorage.getItem(PENDING_KEY)
    if (!mark) return true
    if (mark === runningId()) return false
    await AsyncStorage.removeItem(PENDING_KEY)
    return true
  } catch {
    // Storage unreadable: the reload stays allowed
    return true
  }
}

/** Reloads into the downloaded update. Resolves false if it could not. */
export async function reloadIntoUpdate(): Promise<boolean> {
  try {
    await AsyncStorage.setItem(PENDING_KEY, runningId())
    await Updates.reloadAsync()
    return true
  } catch {
    await AsyncStorage.removeItem(PENDING_KEY).catch(() => {})
    return false
  }
}

interface RunOptions {
  /** True when the native launch check already downloaded an update. */
  isPending: () => boolean
  onPhase: (phase: StartupUpdatePhase) => void
}

/**
 * The cold-start flow. Any failure, timeout or "no update" ends in `done`,
 * which means "open the app normally".
 */
export async function runStartupUpdate({ isPending, onPhase }: RunOptions): Promise<void> {
  if (!updatesUsable()) return onPhase('done')
  try {
    const canReload = await reloadAllowed()
    let ready = isPending()
    if (!ready) {
      const check = await withTimeout(Updates.checkForUpdateAsync(), CHECK_TIMEOUT_MS)
      // The native check may have finished the download while we waited
      ready = isPending()
      if (!ready && !check.isAvailable) return onPhase('done')
      if (!ready && !canReload) {
        // Download only: it applies on the next cold start, without UI
        Updates.fetchUpdateAsync().catch(() => {})
        return onPhase('done')
      }
    }
    if (!canReload) return onPhase('done')
    if (!ready) {
      onPhase('downloading')
      await withTimeout(Updates.fetchUpdateAsync(), FETCH_TIMEOUT_MS)
    }
    onPhase('applying')
    await new Promise((r) => setTimeout(r, SETTLE_MS))
    if (!(await reloadIntoUpdate())) onPhase('done')
  } catch {
    onPhase('done')
  }
}
