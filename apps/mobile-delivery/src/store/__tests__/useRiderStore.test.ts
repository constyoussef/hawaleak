import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  applyQueue,
  newClientEventId,
  selectTask,
  useRiderStore,
  type QueuedEvent,
} from '@/store/useRiderStore'
import * as riderApi from '@/lib/riderApi'
import { httpError, task } from '@/__tests__/helpers'

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.1.0' } },
}))
jest.mock('expo-secure-store', () => ({}))
jest.mock('@/lib/riderApi')
const api = riderApi as jest.Mocked<typeof riderApi>

const profile = {
  displayName: 'أحمد',
  status: 'ACTIVE',
  available: true,
  availableChangedAt: null,
  mustChangePassword: false,
} as const

beforeEach(async () => {
  Object.values(api).forEach((f) => typeof f === 'function' && (f as jest.Mock).mockReset())
  await AsyncStorage.clear()
  await useRiderStore.getState().clear()
  useRiderStore.setState({ serverTask: task(), profile: { ...profile } })
  api.fetchActiveTask.mockResolvedValue(null)
  api.fetchMe.mockResolvedValue({ ...profile })
})

describe('offline queue', () => {
  it('applies an event optimistically while offline and keeps it queued', async () => {
    api.postTaskEvent.mockRejectedValue(httpError(null))
    await useRiderStore.getState().act('AT_PICKUP')
    const s = useRiderStore.getState()
    expect(s.queue).toHaveLength(1)
    expect(selectTask(s)?.status).toBe('AT_PICKUP')
    expect(selectTask(s)?.allowedNext).toEqual(['PICKED_UP'])
    // Survives a restart.
    expect(
      JSON.parse((await AsyncStorage.getItem('hawaleak_delivery_rider_v1'))!)
        .queue,
    ).toHaveLength(1)
  })

  it('keeps the event on 5xx and retries it with the same clientEventId (duplicate-safe)', async () => {
    api.postTaskEvent.mockRejectedValueOnce(httpError(503))
    await useRiderStore.getState().act('AT_PICKUP')
    const first = api.postTaskEvent.mock.calls[0]![1]
    api.postTaskEvent.mockResolvedValueOnce(
      task({ status: 'AT_PICKUP', allowedNext: ['PICKED_UP'] }),
    )
    await useRiderStore.getState().flush()
    expect(api.postTaskEvent).toHaveBeenCalledTimes(2)
    expect(api.postTaskEvent.mock.calls[1]![1].clientEventId).toBe(
      first.clientEventId,
    )
    expect(useRiderStore.getState().queue).toHaveLength(0)
    expect(useRiderStore.getState().serverTask?.status).toBe('AT_PICKUP')
  })

  it('sends in order and stops at the first failure without reordering', async () => {
    const queue: QueuedEvent[] = (
      ['AT_PICKUP', 'PICKED_UP', 'AT_DROPOFF'] as const
    ).map((type, i) => ({
      clientEventId: `evt-0000000${i}`,
      taskId: 'task-1',
      type,
      deviceAt: `2026-12-12T10:0${i}:00.000Z`,
    }))
    useRiderStore.setState({ queue })
    api.postTaskEvent
      .mockResolvedValueOnce(task({ status: 'AT_PICKUP' }))
      .mockRejectedValueOnce(httpError(null))
    await useRiderStore.getState().flush()
    expect(api.postTaskEvent.mock.calls.map((c) => c[1].type)).toEqual([
      'AT_PICKUP',
      'PICKED_UP',
    ])
    expect(useRiderStore.getState().queue.map((e) => e.type)).toEqual([
      'PICKED_UP',
      'AT_DROPOFF',
    ])
    // Next try resumes at the head.
    api.postTaskEvent.mockClear()
    api.postTaskEvent.mockResolvedValue(task({ status: 'AT_DROPOFF' }))
    await useRiderStore.getState().flush()
    expect(api.postTaskEvent.mock.calls.map((c) => c[1].type)).toEqual([
      'PICKED_UP',
      'AT_DROPOFF',
    ])
    expect(useRiderStore.getState().queue).toHaveLength(0)
  })

  it('409 drops the event and what depended on it, and shows the server task with a notice', async () => {
    useRiderStore.setState({
      queue: [
        {
          clientEventId: 'evt-00000001',
          taskId: 'task-1',
          type: 'AT_PICKUP',
          deviceAt: '2026-12-12T10:00:00.000Z',
        },
        {
          clientEventId: 'evt-00000002',
          taskId: 'task-1',
          type: 'PICKED_UP',
          deviceAt: '2026-12-12T10:01:00.000Z',
        },
      ],
    })
    const server = task({ status: 'CANCELLED', allowedNext: [] })
    api.postTaskEvent.mockRejectedValue(
      httpError(409, { code: 'EVENT_NOT_APPLICABLE', data: server }),
    )
    await useRiderStore.getState().flush()
    const s = useRiderStore.getState()
    expect(api.postTaskEvent).toHaveBeenCalledTimes(1)
    expect(s.queue).toHaveLength(0)
    expect(s.serverTask).toEqual(server)
    expect(s.notice).toBeTruthy()
  })

  it('400 (deviceAt too old) drops the event with a notice and re-reads the active task', async () => {
    api.postTaskEvent.mockRejectedValue(
      httpError(400, { message: 'deviceAt too old' }),
    )
    api.fetchActiveTask.mockResolvedValue(task({ status: 'ASSIGNED' }))
    await useRiderStore.getState().act('AT_PICKUP')
    const s = useRiderStore.getState()
    expect(api.postTaskEvent).toHaveBeenCalledTimes(1)
    expect(s.queue).toHaveLength(0)
    expect(s.notice).toBeTruthy()
    expect(selectTask(s)?.status).toBe('ASSIGNED')
  })

  it('refresh sends the queue first and does not overwrite the local view while offline', async () => {
    api.postTaskEvent.mockRejectedValue(httpError(null))
    await useRiderStore.getState().act('AT_PICKUP')
    await useRiderStore.getState().refresh()
    expect(api.fetchActiveTask).not.toHaveBeenCalled()
    expect(selectTask(useRiderStore.getState())?.status).toBe('AT_PICKUP')
  })

  it('refuses events the task does not allow and FAILED without a reason', async () => {
    api.postTaskEvent.mockRejectedValue(httpError(null))
    await useRiderStore.getState().act('DELIVERED')
    expect(useRiderStore.getState().queue).toHaveLength(0)
    useRiderStore.setState({
      serverTask: task({
        status: 'AT_DROPOFF',
        allowedNext: ['DELIVERED', 'FAILED'],
      }),
    })
    await useRiderStore.getState().act('FAILED', '  ')
    expect(useRiderStore.getState().queue).toHaveLength(0)
    await useRiderStore.getState().act('FAILED', 'العميل مش موجود')
    expect(useRiderStore.getState().queue[0]).toMatchObject({
      type: 'FAILED',
      reason: 'العميل مش موجود',
    })
  })

  it('generates distinct uuid v4 ids', () => {
    const a = newClientEventId()
    expect(a).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
    expect(newClientEventId()).not.toBe(a)
  })

  it('applyQueue ignores events of another task', () => {
    const q: QueuedEvent[] = [
      {
        clientEventId: 'x-0000000',
        taskId: 'other',
        type: 'AT_PICKUP',
        deviceAt: '2026-12-12T10:00:00.000Z',
      },
    ]
    expect(applyQueue(task(), q)?.status).toBe('ASSIGNED')
  })
})

describe('availability', () => {
  it('flips at once and keeps the server answer', async () => {
    let resolve!: (p: typeof profile) => void
    api.putAvailability.mockReturnValue(
      new Promise((r) => (resolve = r as never)),
    )
    const p = useRiderStore.getState().setAvailable(false)
    expect(useRiderStore.getState().profile?.available).toBe(false)
    resolve({ ...profile, available: false } as never)
    await p
    expect(useRiderStore.getState().profile?.available).toBe(false)
  })

  it('rolls back and flags the error when the server refuses', async () => {
    api.putAvailability.mockRejectedValue(httpError(500))
    await useRiderStore.getState().setAvailable(false)
    expect(useRiderStore.getState().profile?.available).toBe(true)
    expect(useRiderStore.getState().availabilityError).toBe(true)
  })
})
