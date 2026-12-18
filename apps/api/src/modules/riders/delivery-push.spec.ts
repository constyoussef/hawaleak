import { Logger } from '@nestjs/common'
import { AdminRidersService } from './admin-riders.service'
import { DeliveryDispatchService } from './delivery-dispatch.service'
import { DeliveryRequestsService } from './delivery-requests.service'
import { codeOf, offerRow, riderCtx, seedRequest, seedWorld, taskRow } from './testing/delivery-fixtures'

/** Pushes wired to the delivery events (ADR-029): sent once, after the commit, never failing the action. */
function setup(pushImpl?: { sendToRiders?: jest.Mock; sendToUser?: jest.Mock }) {
  const { db, rider } = seedWorld()
  const push = {
    sendToRiders: pushImpl?.sendToRiders ?? jest.fn(async () => undefined),
    sendToUser: pushImpl?.sendToUser ?? jest.fn(async () => undefined),
  }
  const riderTasks = { get: jest.fn(async (_r: unknown, id: string) => ({ data: { id } })) }
  const dispatch = new DeliveryDispatchService(db.client as never, riderTasks as never, push as never)
  const requests = new DeliveryRequestsService(db.client as never, {} as never, dispatch, push as never)
  const flush = () => new Promise((r) => setImmediate(r))
  return { db, rider, push, dispatch, requests, riderTasks, flush }
}

describe('delivery pushes', () => {
  beforeEach(() => jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined))
  afterEach(() => jest.restoreAllMocks())

  describe('new offer', () => {
    it('tells the offered rider once, with ids only', async () => {
      const { db, rider, push, dispatch, flush } = setup()
      rider('r1')
      const req = seedRequest(db)
      await dispatch.offer('staff1', req.id, 'r1')
      await flush()
      const [offer] = db.rows('deliveryOffer')
      expect(push.sendToRiders).toHaveBeenCalledTimes(1)
      expect(push.sendToRiders).toHaveBeenCalledWith(['r1'], { id: 'delivery.offer.new', params: { requestId: req.id, offerId: offer.id } })
      expect(JSON.stringify(push.sendToRiders.mock.calls)).not.toMatch(/Ahmed|01012345678|Building 12|Two bags/)
    })

    it('a retry under the same key sends nothing more', async () => {
      const { db, rider, push, dispatch, flush } = setup()
      rider('r1')
      const req = seedRequest(db)
      await dispatch.offer('staff1', req.id, 'r1', 'k1')
      await dispatch.offer('staff1', req.id, 'r1', 'k1')
      await flush()
      expect(push.sendToRiders).toHaveBeenCalledTimes(1)
    })

    it('a refused offer sends nothing', async () => {
      const { db, rider, push, dispatch, flush } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'ACTIVE' })
      expect(await codeOf(dispatch.offer('staff1', req.id, 'r1'))).toBe('REQUEST_NOT_OFFERABLE')
      await flush()
      expect(push.sendToRiders).not.toHaveBeenCalled()
    })

    it.each([
      ['rejects', () => jest.fn(async () => Promise.reject(new Error('expo down')))],
      ['throws', () => jest.fn(() => { throw new Error('boom') })],
    ])('a push that %s does not fail the offer', async (_n, make) => {
      const { db, rider, dispatch, flush } = setup({ sendToRiders: make() })
      rider('r1')
      const req = seedRequest(db)
      await expect(dispatch.offer('staff1', req.id, 'r1')).resolves.toBeUndefined()
      await flush()
      expect(db.rows('deliveryRequest', { id: req.id })[0].status).toBe('OFFERING')
    })
  })

  describe('offer expired', () => {
    it('tells the rider once; a second sweep finds nothing', async () => {
      const { db, rider, push, dispatch, flush } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'OFFERING', round: 1 })
      const offer = offerRow(db, req.id, 'r1', { expiresAt: new Date(Date.now() - 1000) })
      expect(await dispatch.expireDue()).toBe(1)
      expect(await dispatch.expireDue()).toBe(0)
      await flush()
      expect(push.sendToRiders).toHaveBeenCalledTimes(1)
      expect(push.sendToRiders).toHaveBeenCalledWith(['r1'], { id: 'delivery.offer.expired', params: { requestId: req.id, offerId: offer.id } })
    })

    it('a failing push does not stop the sweep', async () => {
      const { db, rider, dispatch, flush } = setup({ sendToRiders: jest.fn(async () => Promise.reject(new Error('x'))) })
      rider('r1')
      const req = seedRequest(db, { status: 'OFFERING', round: 1 })
      offerRow(db, req.id, 'r1', { expiresAt: new Date(Date.now() - 1000) })
      expect(await dispatch.expireDue()).toBe(1)
      await flush()
      expect(db.rows('deliveryRequest', { id: req.id })[0].status).toBe('PENDING')
    })

    it('an accept that finds the offer expired sends no push', async () => {
      const { db, rider, push, dispatch, flush } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'OFFERING', round: 1 })
      const offer = offerRow(db, req.id, 'r1', { expiresAt: new Date(Date.now() - 1000) })
      expect(await codeOf(dispatch.accept(riderCtx('r1') as never, offer.id))).toBe('OFFER_EXPIRED')
      await flush()
      expect(push.sendToRiders).not.toHaveBeenCalled()
    })
  })

  describe('request cancelled', () => {
    it('tells the rider on the run once', async () => {
      const { db, rider, push, requests, flush } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'ACTIVE' })
      taskRow(db, req.id, 'r1')
      await requests.cancelForAdmin('staff1', req.id, 'customer left', 'k1')
      await requests.cancelForAdmin('staff1', req.id, 'customer left', 'k1')
      await flush()
      expect(push.sendToRiders).toHaveBeenCalledTimes(1)
      expect(push.sendToRiders).toHaveBeenCalledWith(['r1'], { id: 'delivery.request.cancelled', params: { requestId: req.id } })
    })

    it('tells the riders whose open offers were withdrawn', async () => {
      const { db, rider, push, requests, flush } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'OFFERING', round: 1 })
      offerRow(db, req.id, 'r1')
      await requests.cancelForAdmin('staff1', req.id, 'customer left')
      await flush()
      expect(push.sendToRiders).toHaveBeenCalledTimes(1)
      expect(push.sendToRiders).toHaveBeenCalledWith(['r1'], { id: 'delivery.offer.cancelled', params: { requestId: req.id } })
    })

    it('a request nobody was working on sends nothing', async () => {
      const { db, push, requests, flush } = setup()
      const req = seedRequest(db)
      await requests.cancelForAdmin('staff1', req.id, 'customer left')
      await flush()
      expect(push.sendToRiders).not.toHaveBeenCalled()
    })

    it('a push that fails does not fail the cancel', async () => {
      const { db, rider, requests, flush } = setup({ sendToRiders: jest.fn(async () => Promise.reject(new Error('x'))) })
      rider('r1')
      const req = seedRequest(db, { status: 'ACTIVE' })
      taskRow(db, req.id, 'r1')
      await expect(requests.cancelForAdmin('staff1', req.id, 'customer left')).resolves.toBeDefined()
      await flush()
      expect(db.rows('deliveryRequest', { id: req.id })[0].status).toBe('CANCELLED')
    })
  })

  describe('staff assign, take back, reassign', () => {
    it('override: tells the new rider, and the rider whose open offer it withdrew', async () => {
      const { db, rider, push, dispatch, flush } = setup()
      rider('r1')
      rider('r2')
      const req = seedRequest(db, { status: 'OFFERING', round: 1 })
      offerRow(db, req.id, 'r1')
      await dispatch.assignOverride('staff1', req.id, 'r2', 'agreed by phone')
      await flush()
      expect(push.sendToRiders).toHaveBeenCalledTimes(2)
      expect(push.sendToRiders).toHaveBeenCalledWith(['r2'], { id: 'delivery.task.assigned', params: { requestId: req.id } })
      expect(push.sendToRiders).toHaveBeenCalledWith(['r1'], { id: 'delivery.offer.cancelled', params: { requestId: req.id } })
    })

    it('unassign: tells the rider the run was taken back', async () => {
      const { db, rider, push, dispatch, flush } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'ACTIVE' })
      taskRow(db, req.id, 'r1')
      await dispatch.unassign('staff1', req.id, 'rider unreachable')
      await flush()
      expect(push.sendToRiders).toHaveBeenCalledTimes(1)
      expect(push.sendToRiders).toHaveBeenCalledWith(['r1'], { id: 'delivery.task.unassigned', params: { requestId: req.id } })
    })

    it('reassign: the old rider is told it was taken back, the new one that it was assigned', async () => {
      const { db, rider, push, dispatch, flush } = setup()
      rider('r1')
      rider('r2')
      const req = seedRequest(db, { status: 'ACTIVE' })
      taskRow(db, req.id, 'r1')
      await dispatch.reassign('staff1', req.id, 'r2', 'closer rider')
      await flush()
      expect(push.sendToRiders.mock.calls.map((c) => [c[0], c[1].id])).toEqual([
        [['r1'], 'delivery.task.unassigned'],
        [['r2'], 'delivery.task.assigned'],
      ])
    })
  })
})

describe('rider approval push', () => {
  const profile = (status: string) => ({ id: 'r1', userId: 'u1', displayName: 'Omar', status, available: false, availableChangedAt: null, mustChangePassword: true, createdAt: new Date(), deletedAt: null, user: { phone: '+201012345678' } })
  function make(status: string, sendToUser: jest.Mock = jest.fn(async () => undefined)) {
    const tx = { riderProfile: { update: jest.fn() }, auditEvent: { create: jest.fn() } }
    const prisma = {
      riderProfile: { findUnique: jest.fn(async () => profile(status)) },
      deliveryTask: { findMany: jest.fn(async () => []) },
      $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    }
    const svc = new AdminRidersService(prisma as never, {} as never, {} as never, { sendToUser } as never)
    return { svc, sendToUser }
  }
  const flush = () => new Promise((r) => setImmediate(r))

  it('PENDING to ACTIVE tells the rider once, with no personal data', async () => {
    const { svc, sendToUser } = make('PENDING')
    await svc.activate('r1', 'admin1')
    await flush()
    expect(sendToUser).toHaveBeenCalledTimes(1)
    expect(sendToUser).toHaveBeenCalledWith('u1', 'delivery', { id: 'delivery.rider.approved' })
  })

  it.each(['ACTIVE', 'SUSPENDED'])('%s sends nothing', async (status) => {
    const { svc, sendToUser } = make(status)
    await svc.activate('r1', 'admin1')
    await flush()
    expect(sendToUser).not.toHaveBeenCalled()
  })

  it('a failing push does not fail the approval', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const { svc } = make('PENDING', jest.fn(async () => Promise.reject(new Error('x'))))
    await expect(svc.activate('r1', 'admin1')).resolves.toBeDefined()
    await flush()
  })
})
