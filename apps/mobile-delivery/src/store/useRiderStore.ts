import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import type {
  RiderEventType,
  RiderProfileView,
  RiderTaskView,
} from '@hawaleak/types'
import { httpStatus } from '@/lib/api'
import {
  fetchActiveTask,
  fetchMe,
  postTaskEvent,
  putAvailability,
} from '@/lib/riderApi'
import { STR } from '@/lib/strings'

const STORAGE_KEY = 'hawaleak_delivery_rider_v1'

/** The arrows a rider may drive; mirrors the API's rider-state-machine. */
export const NEXT_EVENTS: Record<string, RiderEventType[]> = {
  ASSIGNED: ['AT_PICKUP'],
  AT_PICKUP: ['PICKED_UP'],
  PICKED_UP: ['AT_DROPOFF'],
  AT_DROPOFF: ['DELIVERED', 'FAILED'],
}

export interface QueuedEvent {
  clientEventId: string
  taskId: string
  type: RiderEventType
  /** The device clock when the rider tapped (ISO 8601). */
  deviceAt: string
  reason?: string
}

/** A v4 UUID. The server accepts any 8-64 char token, so uniqueness is all that matters. */
export function newClientEventId(): string {
  const bytes = new Uint8Array(16)
  const c = (
    globalThis as {
      crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array }
    }
  ).crypto
  if (c?.getRandomValues) c.getRandomValues(bytes)
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256)
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** The task as the rider sees it: the last server state with the queued events applied on top. */
export function applyQueue(
  task: RiderTaskView | null,
  queue: QueuedEvent[],
): RiderTaskView | null {
  if (!task) return null
  let view = task
  for (const e of queue) {
    if (e.taskId !== task.id) continue
    view = {
      ...view,
      status: e.type,
      allowedNext: NEXT_EVENTS[e.type] ?? [],
      ...(e.type === 'FAILED' ? { failReason: e.reason ?? null } : {}),
    }
  }
  return view
}

interface RiderState {
  loaded: boolean
  profile: RiderProfileView | null
  /** Last state the server confirmed. Screens read `selectTask`, not this. */
  serverTask: RiderTaskView | null
  queue: QueuedEvent[]
  /** A short, dismissible line (a 409 or a dropped event). */
  notice: string | null
  availabilityError: boolean
  load: () => Promise<void>
  refresh: () => Promise<void>
  act: (type: RiderEventType, reason?: string) => Promise<void>
  flush: () => Promise<void>
  setAvailable: (available: boolean) => Promise<void>
  dismissNotice: () => void
  clear: () => Promise<void>
}

export const selectTask = (s: Pick<RiderState, 'serverTask' | 'queue'>) =>
  applyQueue(s.serverTask, s.queue)

const initial = {
  loaded: false,
  profile: null,
  serverTask: null,
  queue: [] as QueuedEvent[],
  notice: null,
  availabilityError: false,
}

async function persist(): Promise<void> {
  const { serverTask, queue, profile } = useRiderStore.getState()
  try {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ serverTask, queue, profile }),
    )
  } catch {
    // Storage full or unavailable: the in-memory queue still works this session.
  }
}

let flushing: Promise<void> | null = null

export const useRiderStore = create<RiderState>((set, get) => ({
  ...initial,

  async load() {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY)
      if (raw) {
        const saved = JSON.parse(raw) as Partial<
          Pick<RiderState, 'serverTask' | 'queue' | 'profile'>
        >
        set({
          serverTask: saved.serverTask ?? null,
          queue: Array.isArray(saved.queue) ? saved.queue : [],
          profile: saved.profile ?? null,
        })
      }
    } catch {
      // Unreadable storage is the same as an empty queue.
    }
    set({ loaded: true })
    await get().refresh()
  },

  /** Send what is queued first, then read the server's profile and active task. Never throws. */
  async refresh() {
    await get().flush()
    if (get().queue.length > 0) return // still offline: keep the local view
    try {
      const [profile, task] = await Promise.all([fetchMe(), fetchActiveTask()])
      // An event queued while these requests were in flight makes them stale.
      if (get().queue.length > 0) return
      set({ profile, serverTask: task })
      await persist()
    } catch {
      // Offline: the persisted state stays on screen.
    }
  },

  async act(type, reason) {
    const task = selectTask(get())
    if (!task || !task.allowedNext.includes(type)) return
    if (type === 'FAILED' && (reason?.trim().length ?? 0) < 3) return
    const event: QueuedEvent = {
      clientEventId: newClientEventId(),
      taskId: task.id,
      type,
      deviceAt: new Date().toISOString(),
      ...(type === 'FAILED' ? { reason: reason!.trim() } : {}),
    }
    set((s) => ({ queue: [...s.queue, event], notice: null }))
    await persist()
    await get().flush()
  },

  /**
   * Send the queue in order, one event at a time; never reorders. The
   * server decides: 409 and 400 drop the event (and what depended on it),
   * network and 5xx keep it for the next try.
   */
  flush() {
    if (flushing) return flushing
    flushing = (async () => {
      let dropped = false
      while (get().queue.length > 0) {
        const head = get().queue[0]!
        const removeFor = (all: boolean) =>
          set((s) => ({
            queue: s.queue.filter((e) =>
              all
                ? e.taskId !== head.taskId
                : e.clientEventId !== head.clientEventId,
            ),
          }))
        try {
          const task = await postTaskEvent(head.taskId, {
            type: head.type,
            clientEventId: head.clientEventId,
            deviceAt: head.deviceAt,
            ...(head.reason ? { reason: head.reason } : {}),
          })
          set((s) => ({
            queue: s.queue.filter(
              (e) => e.clientEventId !== head.clientEventId,
            ),
            serverTask: s.serverTask?.id === head.taskId ? task : s.serverTask,
          }))
        } catch (e) {
          const status = httpStatus(e)
          const body = (
            e as {
              response?: { data?: { code?: string; data?: RiderTaskView } }
            }
          ).response?.data
          if (status === 409 && body?.data) {
            removeFor(true)
            set({ serverTask: body.data, notice: STR.noticeConflict })
          } else if (status === 400 || status === 404 || status === 409) {
            removeFor(true)
            dropped = true
            set({
              notice:
                status === 400
                  ? STR.noticeExpired
                  : status === 404
                    ? STR.noticeGone
                    : STR.noticeConflict,
            })
          } else {
            break // network, 5xx, throttled, signed out, password gate: keep and retry later
          }
        }
        await persist()
      }
      if (dropped && get().queue.length === 0) {
        try {
          set({ serverTask: await fetchActiveTask() })
          await persist()
        } catch {
          // Offline: the next refresh reads it.
        }
      }
    })().finally(() => {
      flushing = null
    })
    return flushing
  },

  /** Optimistic: flip at once, roll back and say so when the server refuses. */
  async setAvailable(available) {
    const before = get().profile
    if (!before) return
    set({ profile: { ...before, available }, availabilityError: false })
    try {
      const profile = await putAvailability(available)
      set({ profile })
      await persist()
    } catch {
      set({ profile: before, availabilityError: true })
    }
  },

  dismissNotice: () => set({ notice: null }),

  async clear() {
    set({ ...initial, loaded: true })
    try {
      await AsyncStorage.removeItem(STORAGE_KEY)
    } catch {
      // Nothing to forget.
    }
  },
}))
