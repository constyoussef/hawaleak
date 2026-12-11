import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import { AdminDeliveryService } from './admin-delivery.service'

const NOW = new Date('2026-12-12T10:00:00Z')
const task = (over: Record<string, unknown> = {}) => ({
  id: 't1', source: 'ADMIN', status: 'SEARCHING_RIDER', version: 0, pickupPlaceId: 'p1',
  pickupPlace: { id: 'p1', name: 'Pharmacy', nameAr: null }, rider: null, riderId: null,
  dropoffLabel: 'Test: station', dropoffLat: 28.1, dropoffLng: 31.8, failReason: null, cancelReason: null,
  createdAt: NOW, updatedAt: NOW, ...over,
})

describe('AdminDeliveryService', () => {
  const tx = {
    $executeRaw: jest.fn(),
    deliveryTask: { create: jest.fn(), updateMany: jest.fn(), count: jest.fn() },
    deliveryStatusHistory: { create: jest.fn() },
    riderProfile: { findUniqueOrThrow: jest.fn() },
    auditEvent: { create: jest.fn() },
  }
  const prisma = {
    place: { findUnique: jest.fn() },
    riderProfile: { findUnique: jest.fn() },
    deliveryTask: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    deliveryStatusHistory: { findMany: jest.fn() },
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  }
  const service = new AdminDeliveryService(prisma as never)

  beforeEach(() => {
    jest.resetAllMocks()
    prisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx))
    prisma.deliveryStatusHistory.findMany.mockResolvedValue([])
    tx.deliveryTask.updateMany.mockResolvedValue({ count: 1 })
    tx.deliveryTask.count.mockResolvedValue(0)
  })

  const historyOf = () => tx.deliveryStatusHistory.create.mock.calls[0][0].data
  const auditOf = () => tx.auditEvent.create.mock.calls[0][0].data

  describe('create', () => {
    const dto = { pickupPlaceId: 'p1', dropoffLabel: 'Test: station', dropoffLat: 28.1, dropoffLng: 31.8 }

    it('creates an ADMIN-source SEARCHING_RIDER task with a history row and an audit event', async () => {
      prisma.place.findUnique.mockResolvedValue({ id: 'p1' })
      tx.deliveryTask.create.mockResolvedValue({ id: 't1' })
      prisma.deliveryTask.findUnique.mockResolvedValue(task())
      const res = await service.create(dto, 'admin1')
      expect(tx.deliveryTask.create.mock.calls[0][0].data).toMatchObject({
        source: 'ADMIN', status: 'SEARCHING_RIDER', createdById: 'admin1', dropoffLat: 28.1,
      })
      expect(historyOf()).toMatchObject({ from: null, to: 'SEARCHING_RIDER', actorKind: 'ADMIN', actorId: 'admin1' })
      expect(auditOf()).toMatchObject({ action: 'delivery_task.created', entityType: 'DeliveryTask', entityId: 't1' })
      expect(res.data.status).toBe('SEARCHING_RIDER')
    })

    it('rejects an unknown pickup place', async () => {
      prisma.place.findUnique.mockResolvedValue(null)
      await expect(service.create(dto, 'a')).rejects.toBeInstanceOf(BadRequestException)
      expect(prisma.$transaction).not.toHaveBeenCalled()
    })
  })

  describe('assign', () => {
    const rider = (over = {}) => ({ id: 'r1', status: 'ACTIVE', available: true, ...over })
    beforeEach(() => {
      prisma.deliveryTask.findUnique.mockResolvedValue(task())
      prisma.riderProfile.findUnique.mockResolvedValue({ id: 'r1' })
      tx.riderProfile.findUniqueOrThrow.mockResolvedValue(rider())
    })

    it('assigns an ACTIVE, available, idle rider: version check, history, audit, rider row locked', async () => {
      await service.assign('t1', 'r1', 'admin1')
      expect(tx.$executeRaw).toHaveBeenCalled()
      expect(tx.deliveryTask.updateMany).toHaveBeenCalledWith({
        where: { id: 't1', status: 'SEARCHING_RIDER', version: 0 },
        data: { riderId: 'r1', status: 'ASSIGNED', version: { increment: 1 } },
      })
      expect(historyOf()).toMatchObject({ from: 'SEARCHING_RIDER', to: 'ASSIGNED', actorKind: 'ADMIN', actorId: 'admin1' })
      expect(auditOf()).toMatchObject({ action: 'delivery_task.assigned', before: { status: 'SEARCHING_RIDER' }, after: { status: 'ASSIGNED', riderId: 'r1' } })
    })

    it.each([['SUSPENDED', true], ['PENDING', true], ['ACTIVE', false]])('refuses a %s rider with available=%s (409 RIDER_NOT_AVAILABLE)', async (status, available) => {
      tx.riderProfile.findUniqueOrThrow.mockResolvedValue(rider({ status, available }))
      await expect(service.assign('t1', 'r1', 'a')).rejects.toMatchObject({ response: { code: 'RIDER_NOT_AVAILABLE' } })
      expect(tx.deliveryTask.updateMany).not.toHaveBeenCalled()
    })

    it('refuses a rider who already has an active task (409 RIDER_BUSY)', async () => {
      tx.deliveryTask.count.mockResolvedValue(1)
      await expect(service.assign('t1', 'r1', 'a')).rejects.toMatchObject({ response: { code: 'RIDER_BUSY' } })
      expect(tx.deliveryStatusHistory.create).not.toHaveBeenCalled()
    })

    it.each(['CREATED', 'ASSIGNED', 'DELIVERED', 'CANCELLED'])('refuses a task that is %s (409 TASK_NOT_ASSIGNABLE)', async (status) => {
      prisma.deliveryTask.findUnique.mockResolvedValue(task({ status }))
      await expect(service.assign('t1', 'r1', 'a')).rejects.toMatchObject({ response: { code: 'TASK_NOT_ASSIGNABLE' } })
    })

    it('404s for an unknown rider or task', async () => {
      prisma.riderProfile.findUnique.mockResolvedValue(null)
      await expect(service.assign('t1', 'nope', 'a')).rejects.toBeInstanceOf(NotFoundException)
      prisma.deliveryTask.findUnique.mockResolvedValue(null)
      await expect(service.assign('nope', 'r1', 'a')).rejects.toBeInstanceOf(NotFoundException)
    })

    it('409 TASK_CHANGED when the optimistic update matches nothing, and writes no history', async () => {
      tx.deliveryTask.updateMany.mockResolvedValue({ count: 0 })
      await expect(service.assign('t1', 'r1', 'a')).rejects.toMatchObject({ response: { code: 'TASK_CHANGED' } })
      expect(tx.deliveryStatusHistory.create).not.toHaveBeenCalled()
    })
  })

  describe('cancel', () => {
    it.each(['CREATED', 'SEARCHING_RIDER', 'ASSIGNED', 'AT_PICKUP', 'PICKED_UP', 'AT_DROPOFF', 'UNASSIGNABLE'])('cancels from %s with the reason stored, in history and in the audit', async (status) => {
      prisma.deliveryTask.findUnique.mockResolvedValue(task({ status, version: 3 }))
      await service.cancel('t1', { reason: ' customer called ' }, 'admin1')
      expect(tx.deliveryTask.updateMany).toHaveBeenCalledWith({
        where: { id: 't1', status, version: 3 },
        data: { cancelReason: 'customer called', status: 'CANCELLED', version: { increment: 1 } },
      })
      expect(historyOf()).toMatchObject({ from: status, to: 'CANCELLED', actorKind: 'ADMIN', note: 'customer called' })
      expect(auditOf()).toMatchObject({ action: 'delivery_task.cancelled', reason: 'customer called' })
    })

    it.each(['DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED'])('refuses %s with 409 TASK_FINISHED', async (status) => {
      prisma.deliveryTask.findUnique.mockResolvedValue(task({ status }))
      await expect(service.cancel('t1', { reason: 'abc' }, 'a')).rejects.toMatchObject({ response: { code: 'TASK_FINISHED' } })
    })

    it('409 TASK_CHANGED when the rider moved the task meanwhile', async () => {
      prisma.deliveryTask.findUnique.mockResolvedValue(task({ status: 'ASSIGNED' }))
      tx.deliveryTask.updateMany.mockResolvedValue({ count: 0 })
      await expect(service.cancel('t1', { reason: 'abc' }, 'a')).rejects.toBeInstanceOf(ConflictException)
    })
  })

  describe('returned', () => {
    it('moves FAILED to RETURNED with an ADMIN history row', async () => {
      prisma.deliveryTask.findUnique.mockResolvedValue(task({ status: 'FAILED', version: 5 }))
      await service.returned('t1', { note: 'back at the branch' }, 'admin1')
      expect(tx.deliveryTask.updateMany).toHaveBeenCalledWith({
        where: { id: 't1', status: 'FAILED', version: 5 },
        data: { status: 'RETURNED', version: { increment: 1 } },
      })
      expect(historyOf()).toMatchObject({ from: 'FAILED', to: 'RETURNED', actorKind: 'ADMIN', note: 'back at the branch' })
      expect(auditOf()).toMatchObject({ action: 'delivery_task.returned' })
    })

    it.each(['ASSIGNED', 'DELIVERED', 'AT_DROPOFF', 'RETURNED'])('refuses a %s task with 409 TASK_NOT_FAILED', async (status) => {
      prisma.deliveryTask.findUnique.mockResolvedValue(task({ status }))
      await expect(service.returned('t1', {}, 'a')).rejects.toMatchObject({ response: { code: 'TASK_NOT_FAILED' } })
    })
  })

  describe('list and get', () => {
    it('filters by status, rider and date range (a bare date covers the whole day)', async () => {
      prisma.deliveryTask.findMany.mockResolvedValue([task()])
      prisma.deliveryTask.count.mockResolvedValue(1)
      await service.list({ status: 'ASSIGNED', riderId: 'r1', from: '2026-12-01', to: '2026-12-02', page: 1, pageSize: 20 })
      expect(prisma.deliveryTask.findMany.mock.calls[0][0].where).toEqual({
        status: 'ASSIGNED', riderId: 'r1',
        createdAt: { gte: new Date('2026-12-01T00:00:00Z'), lt: new Date('2026-12-03T00:00:00Z') },
      })
    })

    it('returns the full history including flagged rows', async () => {
      prisma.deliveryTask.findUnique.mockResolvedValue(task({ status: 'ASSIGNED' }))
      prisma.deliveryStatusHistory.findMany.mockResolvedValue([
        { id: 'h1', from: null, to: 'SEARCHING_RIDER', actorKind: 'ADMIN', actorId: 'a', at: NOW, deviceAt: null, note: null, flagged: false },
        { id: 'h2', from: 'ASSIGNED', to: 'DELIVERED', actorKind: 'RIDER', actorId: 'u', at: NOW, deviceAt: NOW, note: null, flagged: true },
      ])
      const { data } = await service.get('t1')
      expect(data.history.map((h) => h.flagged)).toEqual([false, true])
      expect(data.history[1]).toMatchObject({ actorKind: 'RIDER', to: 'DELIVERED' })
    })

    it('404s for an unknown task', async () => {
      prisma.deliveryTask.findUnique.mockResolvedValue(null)
      await expect(service.get('nope')).rejects.toBeInstanceOf(NotFoundException)
    })
  })
})
