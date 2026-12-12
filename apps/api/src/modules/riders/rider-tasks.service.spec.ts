import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { validate } from 'class-validator'
import { plainToInstance } from 'class-transformer'
import { RiderHistoryQueryDto, RiderTaskEventDto } from './dto/rider-tasks.dto'
import { RiderTasksService } from './rider-tasks.service'
import { allowedNext, canApply } from './rider-state-machine'

const RIDER = { id: 'r1', userId: 'u1', displayName: 'Rider', mustChangePassword: false }
const PLACE = { id: 'p1', name: 'Pharmacy', nameAr: 'صيدلية', address: 'Main st', lat: 1, lng: 2, phone: '+20100' }
const now = () => new Date().toISOString()
const EV = (over: Record<string, unknown> = {}) =>
  ({ type: 'AT_PICKUP', clientEventId: 'evt-00000001', deviceAt: now(), ...over }) as never

type Task = Record<string, any>
type Hist = Record<string, any>

/** A tiny in-memory stand-in for the three tables the service touches. */
function fakePrisma(initial: Partial<Task> = {}) {
  const tasks: Task[] = [
    { id: 't1', riderId: 'r1', status: 'ASSIGNED', version: 0, pickupPlace: PLACE, dropoffLabel: 'Home', dropoffLat: 3, dropoffLng: 4, failReason: null, cancelReason: null, createdAt: new Date(), updatedAt: new Date(), ...initial },
  ]
  const history: Hist[] = []
  const unique = () => new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' })
  const histApi = {
    findUnique: jest.fn(async ({ where }: any) => history.find((h) => h.taskId === where.taskId_clientEventId.taskId && h.clientEventId === where.taskId_clientEventId.clientEventId) ?? null),
    findMany: jest.fn(async ({ where }: any) => history.filter((h) => h.taskId === where.taskId)),
    create: jest.fn(async ({ data }: any) => {
      if (history.some((h) => h.taskId === data.taskId && h.clientEventId === data.clientEventId)) throw unique()
      const row = { id: `h${history.length}`, at: new Date(), flagged: false, ...data }
      history.push(row)
      return row
    }),
  }
  const taskApi = {
    findFirst: jest.fn(async ({ where }: any) => {
      const found = tasks.find((t) => t.id === where.id && t.riderId === where.riderId)
      if (found) return { ...found }
      if (where.riderId && !where.id) return tasks.find((t) => t.riderId === where.riderId && where.status.in.includes(t.status)) ?? null
      return null
    }),
    findMany: jest.fn(async ({ where, skip, take }: any) =>
      tasks.filter((t) => t.riderId === where.riderId && where.status.in.includes(t.status)).slice(skip, skip + take)),
    count: jest.fn(async ({ where }: any) => tasks.filter((t) => t.riderId === where.riderId && where.status.in.includes(t.status)).length),
    updateMany: jest.fn(async ({ where, data }: any) => {
      const t = tasks.find((x) => x.id === where.id && x.riderId === where.riderId && x.status === where.status && x.version === where.version)
      if (!t) return { count: 0 }
      t.status = data.status
      t.version += data.version.increment
      if (data.failReason !== undefined) t.failReason = data.failReason
      return { count: 1 }
    }),
  }
  const profiles = { findUniqueOrThrow: jest.fn(), update: jest.fn() }
  const prisma: any = {
    deliveryTask: taskApi,
    deliveryStatusHistory: histApi,
    riderProfile: profiles,
    $transaction: jest.fn(async (fn: any) => {
      // Roll back only this transaction's own writes on error.
      const undo: (() => void)[] = []
      const tx = {
        deliveryTask: {
          updateMany: async (args: any) => {
            const t = tasks.find((x) => x.id === args.where.id)
            const before = t && { status: t.status, version: t.version, failReason: t.failReason }
            const res = await taskApi.updateMany(args)
            if (res.count && t && before) undo.push(() => Object.assign(t, before))
            return res
          },
        },
        deliveryStatusHistory: {
          create: async (args: any) => {
            const row = await histApi.create(args)
            undo.push(() => history.splice(history.indexOf(row), 1))
            return row
          },
        },
      }
      try {
        return await fn(tx)
      } catch (e) {
        undo.reverse().forEach((u) => u())
        throw e
      }
    }),
  }
  return { prisma, tasks, history }
}

const caught = async (p: Promise<unknown>) => p.then(() => null, (e) => e)

describe('state machine', () => {
  const allowed: [string, string][] = [
    ['ASSIGNED', 'AT_PICKUP'], ['AT_PICKUP', 'PICKED_UP'], ['PICKED_UP', 'AT_DROPOFF'],
    ['AT_DROPOFF', 'DELIVERED'], ['AT_DROPOFF', 'FAILED'],
  ]
  it.each(allowed)('allows %s -> %s', (from, to) => expect(canApply(from as never, to as never)).toBe(true))
  it.each([
    ['ASSIGNED', 'PICKED_UP'], ['ASSIGNED', 'DELIVERED'], ['ASSIGNED', 'FAILED'], ['AT_PICKUP', 'DELIVERED'],
    ['AT_PICKUP', 'FAILED'], ['PICKED_UP', 'FAILED'], ['PICKED_UP', 'DELIVERED'], ['AT_PICKUP', 'AT_PICKUP'],
    ['DELIVERED', 'AT_PICKUP'], ['FAILED', 'DELIVERED'], ['CANCELLED', 'AT_PICKUP'], ['SEARCHING_RIDER', 'AT_PICKUP'],
  ])('forbids %s -> %s', (from, to) => expect(canApply(from as never, to as never)).toBe(false))
  it('has no next action once finished', () => expect(allowedNext('DELIVERED' as never)).toEqual([]))
})

describe('RiderTasksService.event', () => {
  it('walks the happy path to DELIVERED, one history row each', async () => {
    const { prisma, tasks, history } = fakePrisma()
    const svc = new RiderTasksService(prisma)
    for (const [i, type] of ['AT_PICKUP', 'PICKED_UP', 'AT_DROPOFF', 'DELIVERED'].entries()) {
      const res = await svc.event(RIDER, 't1', EV({ type, clientEventId: `evt-0000000${i}` }))
      expect(res.data.status).toBe(type)
    }
    expect(tasks[0].version).toBe(4)
    expect(history.map((h) => [h.from, h.to, h.flagged, h.actorKind, h.actorId])).toEqual([
      ['ASSIGNED', 'AT_PICKUP', false, 'RIDER', 'u1'],
      ['AT_PICKUP', 'PICKED_UP', false, 'RIDER', 'u1'],
      ['PICKED_UP', 'AT_DROPOFF', false, 'RIDER', 'u1'],
      ['AT_DROPOFF', 'DELIVERED', false, 'RIDER', 'u1'],
    ])
    expect(history[0].deviceAt).toBeInstanceOf(Date)
  })

  it('FAILED from AT_DROPOFF stores failReason and the note', async () => {
    const { prisma, tasks, history } = fakePrisma({ status: 'AT_DROPOFF' })
    await new RiderTasksService(prisma).event(RIDER, 't1', EV({ type: 'FAILED', reason: ' customer absent ' }))
    expect(tasks[0]).toMatchObject({ status: 'FAILED', failReason: 'customer absent' })
    expect(history[0].note).toBe('customer absent')
  })

  it('FAILED without a reason is refused by the DTO', async () => {
    const dto = plainToInstance(RiderTaskEventDto, { type: 'FAILED', clientEventId: 'evt-00000001', deviceAt: now() })
    expect((await validate(dto)).map((e) => e.property)).toContain('reason')
    const ok = plainToInstance(RiderTaskEventDto, { type: 'AT_PICKUP', clientEventId: 'evt-00000001', deviceAt: now() })
    expect(await validate(ok)).toEqual([])
  })

  it('DTO rejects unknown types, odd client ids and non-dates', async () => {
    for (const bad of [{ type: 'CANCELLED' }, { clientEventId: 'x' }, { clientEventId: 'a'.repeat(65) }, { deviceAt: 'yesterday' }, { deviceAt: 5 }]) {
      const dto = plainToInstance(RiderTaskEventDto, { type: 'AT_PICKUP', clientEventId: 'evt-00000001', deviceAt: now(), ...bad })
      expect((await validate(dto)).length).toBeGreaterThan(0)
    }
  })

  it('rejects an absurd deviceAt with 400 and stores nothing', async () => {
    const { prisma, history } = fakePrisma()
    const svc = new RiderTasksService(prisma)
    for (const deviceAt of [new Date(Date.now() + 3_600_000).toISOString(), new Date(Date.now() - 30 * 86_400_000).toISOString()]) {
      expect(await caught(svc.event(RIDER, 't1', EV({ deviceAt })))).toBeInstanceOf(BadRequestException)
    }
    expect(history).toHaveLength(0)
  })

  it('a duplicate clientEventId returns the first result and applies nothing twice', async () => {
    const { prisma, tasks, history } = fakePrisma()
    const svc = new RiderTasksService(prisma)
    const first = await svc.event(RIDER, 't1', EV())
    const again = await svc.event(RIDER, 't1', EV())
    expect(again).toEqual(first)
    expect(tasks[0].version).toBe(1)
    expect(history).toHaveLength(1)
  })

  it('a duplicate of a flagged event gets the same 409 and no second row', async () => {
    const { prisma, history } = fakePrisma()
    const svc = new RiderTasksService(prisma)
    const e1 = await caught(svc.event(RIDER, 't1', EV({ type: 'DELIVERED' })))
    const e2 = await caught(svc.event(RIDER, 't1', EV({ type: 'DELIVERED' })))
    expect(e1).toBeInstanceOf(ConflictException)
    expect(e2).toBeInstanceOf(ConflictException)
    expect(e2.getResponse()).toEqual(e1.getResponse())
    expect(history).toHaveLength(1)
  })

  it('concurrent identical requests: one applies, the loser gets the first result via the unique violation', async () => {
    const { prisma, tasks, history } = fakePrisma()
    const svc = new RiderTasksService(prisma)
    const [a, b] = await Promise.all([svc.event(RIDER, 't1', EV()), svc.event(RIDER, 't1', EV())])
    expect(a).toEqual(b)
    expect(a.data.status).toBe('AT_PICKUP')
    expect(tasks[0].version).toBe(1)
    expect(history).toHaveLength(1)
    expect(history[0].flagged).toBe(false)
  })

  it('a unique violation inside the transaction returns the winner\'s result', async () => {
    const { prisma, history } = fakePrisma()
    const svc = new RiderTasksService(prisma)
    // Simulate the other request committing between our replay check and our insert.
    const realCreate = prisma.deliveryStatusHistory.create
    prisma.deliveryStatusHistory.create = jest.fn(async (args: any) => {
      history.push({ id: 'won', at: new Date(), flagged: false, ...args.data })
      return realCreate(args)
    })
    const res = await svc.event(RIDER, 't1', EV())
    expect(res.data.id).toBe('t1')
    expect(history).toHaveLength(1)
  })

  it('an invalid transition stores a flagged row, changes nothing, answers 409 with the current task', async () => {
    const { prisma, tasks, history } = fakePrisma({ status: 'AT_PICKUP', version: 1 })
    const err = await caught(new RiderTasksService(prisma).event(RIDER, 't1', EV({ type: 'DELIVERED' })))
    expect(err).toBeInstanceOf(ConflictException)
    expect(err.getResponse().data).toMatchObject({ status: 'AT_PICKUP', version: 1, allowedNext: ['PICKED_UP'] })
    expect(tasks[0]).toMatchObject({ status: 'AT_PICKUP', version: 1 })
    expect(history).toHaveLength(1)
    expect(history[0]).toMatchObject({ flagged: true, from: 'AT_PICKUP', to: 'DELIVERED' })
  })

  it('a stale event (already applied under another id) is flagged, never applied', async () => {
    const { prisma, tasks, history } = fakePrisma()
    const svc = new RiderTasksService(prisma)
    await svc.event(RIDER, 't1', EV({ clientEventId: 'evt-aaaaaaaa' }))
    const err = await caught(svc.event(RIDER, 't1', EV({ clientEventId: 'evt-bbbbbbbb' })))
    expect(err).toBeInstanceOf(ConflictException)
    expect(tasks[0].version).toBe(1)
    expect(history.map((h) => h.flagged)).toEqual([false, true])
  })

  it('the task changing under the update (0 rows) is flagged against the new status', async () => {
    const { prisma, tasks, history } = fakePrisma()
    const real = prisma.deliveryTask.updateMany
    prisma.deliveryTask.updateMany = jest.fn(async (args: any) => {
      tasks[0].status = 'CANCELLED' // an admin cancelled after our read
      tasks[0].version = 1
      return real(args)
    })
    const err = await caught(new RiderTasksService(prisma).event(RIDER, 't1', EV()))
    expect(err).toBeInstanceOf(ConflictException)
    expect(err.getResponse().data.status).toBe('CANCELLED')
    expect(history).toHaveLength(1)
    expect(history[0]).toMatchObject({ flagged: true, from: 'CANCELLED', to: 'AT_PICKUP' })
  })

  it('someone else\'s or an unknown task is a 404 and stores nothing', async () => {
    const { prisma, history } = fakePrisma({ riderId: 'other' })
    const svc = new RiderTasksService(prisma)
    expect(await caught(svc.event(RIDER, 't1', EV()))).toBeInstanceOf(NotFoundException)
    expect(await caught(svc.event(RIDER, 'nope', EV()))).toBeInstanceOf(NotFoundException)
    expect(await caught(svc.get(RIDER, 't1'))).toBeInstanceOf(NotFoundException)
    expect(history).toHaveLength(0)
  })

  it('a finished task rejects every event as flagged', async () => {
    const { prisma, history } = fakePrisma({ status: 'DELIVERED' })
    const err = await caught(new RiderTasksService(prisma).event(RIDER, 't1', EV()))
    expect(err).toBeInstanceOf(ConflictException)
    expect(history[0].flagged).toBe(true)
  })
})

describe('RiderTasksService reads and availability', () => {
  it('GET tasks/:id includes the history and the pickup place', async () => {
    const { prisma } = fakePrisma()
    const svc = new RiderTasksService(prisma)
    await svc.event(RIDER, 't1', EV())
    const { data } = await svc.get(RIDER, 't1')
    expect(data.pickup).toEqual(PLACE)
    expect(data.history).toHaveLength(1)
    expect(data.allowedNext).toEqual(['PICKED_UP'])
  })

  it('active returns null when idle and the task otherwise', async () => {
    const idle = fakePrisma({ status: 'DELIVERED' })
    expect(await new RiderTasksService(idle.prisma).active(RIDER)).toEqual({ data: null })
    const busy = fakePrisma()
    expect((await new RiderTasksService(busy.prisma).active(RIDER)).data?.id).toBe('t1')
  })

  it('history is paginated and page-shaped', async () => {
    const { prisma } = fakePrisma({ status: 'DELIVERED' })
    const q = plainToInstance(RiderHistoryQueryDto, { page: '2', pageSize: '5' })
    expect(await validate(q)).toEqual([])
    const res = await new RiderTasksService(prisma).history(RIDER, q)
    expect(res).toMatchObject({ items: [], total: 1, page: 2, pageSize: 5 })
    expect(prisma.deliveryTask.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 5, take: 5 }))
    expect((await validate(plainToInstance(RiderHistoryQueryDto, { pageSize: '500' }))).length).toBeGreaterThan(0)
  })

  it('availability sets the flag and the change time, also with an active task', async () => {
    const { prisma } = fakePrisma()
    prisma.riderProfile.update.mockImplementation(async ({ data }: any) => ({ displayName: 'R', status: 'ACTIVE', mustChangePassword: false, ...data }))
    const res = await new RiderTasksService(prisma).setAvailability(RIDER, { available: false })
    expect(prisma.riderProfile.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { available: false, availableChangedAt: expect.any(Date) } })
    // The response carries the time the service wrote (not a time taken by the test: that raced by a millisecond).
    const written: Date = prisma.riderProfile.update.mock.calls[0][0].data.availableChangedAt
    expect(res.data).toMatchObject({ available: false, availableChangedAt: written.toISOString() })
  })

  it('me maps the profile', async () => {
    const { prisma } = fakePrisma()
    prisma.riderProfile.findUniqueOrThrow.mockResolvedValue({ displayName: 'R', status: 'ACTIVE', available: true, availableChangedAt: null, mustChangePassword: true })
    expect(await new RiderTasksService(prisma).me(RIDER)).toEqual({ data: { displayName: 'R', status: 'ACTIVE', available: true, availableChangedAt: null, mustChangePassword: true } })
  })
})
