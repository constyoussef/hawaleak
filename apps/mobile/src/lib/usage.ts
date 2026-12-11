import type {
  UsageEventInput,
  UsageEventsRequest,
  UsageKind,
  UsageSearchRequest,
} from '@hawaleak/types'
import { USAGE_MAX_EVENTS_PER_REQUEST } from '@hawaleak/types'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/useAuthStore'
import { usageStoreHydrated, useUsageStore } from '@/store/useUsageStore'

/**
 * Usage analytics (ADR-049). Everything here is fire-and-forget: nothing
 * throws, blocks the UI or shows an error. Events carry the phone's random
 * install ID; searches are sent on their own with no ID at all. Nothing is
 * tracked while disabled or while a staff/owner session exists.
 *
 * The queue lives in memory only: it is at most a few seconds of taps, it is
 * flushed when the app goes to the background, and not writing it to disk
 * means opting out can never leave events behind.
 */

/** Send a batch this long after the first queued event. */
export const FLUSH_DELAY_MS = 10_000
/** Retry delay after a failed send (offline, 5xx, throttled). */
export const RETRY_DELAY_MS = 30_000
/** Send early once this many events are waiting. */
export const FLUSH_THRESHOLD = 20
/** On failure keep at most this many events (oldest dropped). */
export const MAX_QUEUED = 200
const REQUEST_TIMEOUT_MS = 8_000

let queue: UsageEventInput[] = []
let timer: ReturnType<typeof setTimeout> | null = null
let flushing = false
/** Bumped on opt-out so a batch in flight is not put back afterwards. */
let generation = 0

/**
 * A random UUID v4. Uses crypto.getRandomValues when the runtime has it,
 * else Math.random. It is only an anonymous label for counting phones, not a
 * secret or a credential, so it does not need to be unguessable.
 */
export function makeInstallId(): string {
  const bytes = new Uint8Array(16)
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto
  if (c?.getRandomValues) c.getRandomValues(bytes)
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
  return [hex.slice(0, 4), hex.slice(4, 6), hex.slice(6, 8), hex.slice(8, 10), hex.slice(10)]
    .map((p) => p.join(''))
    .join('-')
}

/** Staff and owners are not counted (the API ignores them too). */
const signedIn = () => !!useAuthStore.getState().token

/** Before the saved choice is read, the default (on) applies; flush checks again. */
const allowed = () => {
  if (signedIn()) return false
  const store = useUsageStore
  return !store.persist.hasHydrated() || store.getState().enabled
}

function clearTimer() {
  if (timer) clearTimeout(timer)
  timer = null
}

function schedule(delay: number) {
  if (timer || queue.length === 0) return
  timer = setTimeout(() => {
    timer = null
    void flushUsage()
  }, delay)
}

/** Queue one event; sends later in a batch. Never throws. */
export function trackEvent(kind: UsageKind, opts: { placeId?: string; areaId?: string } = {}): void {
  try {
    if (!allowed()) return
    const event: UsageEventInput = { kind }
    if (opts.placeId) event.placeId = opts.placeId
    if (opts.areaId) event.areaId = opts.areaId
    queue.push(event)
    if (queue.length > MAX_QUEUED) queue = queue.slice(-MAX_QUEUED)
    if (queue.length >= FLUSH_THRESHOLD) void flushUsage()
    else schedule(FLUSH_DELAY_MS)
  } catch {
    // Analytics must never break the app.
  }
}

/** True when a failed send should be dropped rather than retried (a 4xx other than 429). */
function isFinalRefusal(error: unknown): boolean {
  const status = (error as { response?: { status?: number } } | null)?.response?.status
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 429
}

/** Send what is queued, up to 50 events at a time. Never throws. */
export async function flushUsage(): Promise<void> {
  if (flushing) return
  flushing = true
  clearTimer()
  try {
    await usageStoreHydrated()
    while (queue.length > 0) {
      if (signedIn() || !useUsageStore.getState().enabled) {
        queue = []
        return
      }
      // Wait for the stored session to be read, so a staff phone sends nothing.
      if (!useAuthStore.getState().hydrated) {
        schedule(FLUSH_DELAY_MS)
        return
      }
      const batch = queue.slice(0, USAGE_MAX_EVENTS_PER_REQUEST)
      queue = queue.slice(batch.length)
      const gen = generation
      let installId = useUsageStore.getState().installId
      if (!installId) {
        installId = makeInstallId()
        useUsageStore.getState().setInstallId(installId)
      }
      try {
        await api.post('/usage/events', { installId, events: batch } satisfies UsageEventsRequest, {
          timeout: REQUEST_TIMEOUT_MS,
        })
      } catch (error) {
        if (!isFinalRefusal(error) && gen === generation) {
          queue = [...batch, ...queue].slice(-MAX_QUEUED)
          schedule(RETRY_DELAY_MS)
        }
        return
      }
    }
  } catch {
    // Never surfaces.
  } finally {
    flushing = false
    if (queue.length > 0) schedule(FLUSH_DELAY_MS)
  }
}

/**
 * Record a settled search, immediately, with no install ID (ADR-049: the
 * server stores only words, count, area and date). Never throws.
 */
export async function trackSearch(query: string, resultCount: number, areaId?: string): Promise<void> {
  try {
    const words = query.trim()
    if (!words) return
    await usageStoreHydrated()
    if (!allowed() || !useUsageStore.getState().enabled) return
    const body: UsageSearchRequest = { query: words, resultCount }
    if (areaId) body.areaId = areaId
    await api.post('/usage/searches', body, { timeout: REQUEST_TIMEOUT_MS })
  } catch {
    // Dropped: a lost search count is not worth a retry.
  }
}

/**
 * The switch in حسابي. Off: stop sending, forget queued events and delete the
 * install ID (a later "on" makes a new one). On: nothing is created until the
 * next event.
 */
export function setUsageEnabled(enabled: boolean): void {
  const store = useUsageStore.getState()
  if (!enabled) {
    generation++
    queue = []
    clearTimer()
    store.setInstallId(null)
  }
  store.setEnabled(enabled)
}

/** Test helper: forget in-memory state. */
export function resetUsageForTests(): void {
  generation++
  queue = []
  clearTimer()
  flushing = false
}

/** Test helper: the events waiting to be sent. */
export function queuedUsage(): readonly UsageEventInput[] {
  return queue
}
