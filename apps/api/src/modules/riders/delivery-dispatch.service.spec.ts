import { NotFoundException } from '@nestjs/common'
import { DeliveryDispatchService } from './delivery-dispatch.service'
import { codeOf, offerRow, riderCtx, seedRequest, seedWorld, taskRow } from './testing/delivery-fixtures'

const STAFF = 'staff1'

function setup() {
  const { db, rider } = seedWorld()
  const riderTasks = { get: jest.fn(async (_r: unknown, id: string) => ({ data: { id } })) }
  const svc = new DeliveryDispatchService(db.client as never, riderTasks as never)
  const status = (id: string) => db.rows('deliveryRequest', { id })[0].status
  const events = (requestId: string) => db.rows('deliveryRequestEvent', { requestId })
  return { db, rider, svc, riderTasks, status, events }
}

describe('DeliveryDispatchService', () => {
  describe('offer (row 2)', () => {
    it('PENDING to OFFERING: one offer with an expiry, an event and an audit row', async () => {
      const { db, rider, svc, status, events } = setup()
      rider('r1')
      const req = seedRequest(db)
      const before = Date.now()
      await svc.offer(STAFF, req.id, 'r1')
      expect(status(req.id)).toBe('OFFERING')
      const [offer] = db.rows('deliveryOffer')
      expect(offer).toMatchObject({ requestId: req.id, riderId: 'r1', round: 1, status: 'OFFERED', offeredById: STAFF })
      expect((offer.expiresAt as Date).getTime() - before).toBeGreaterThanOrEqual(44_000)
      expect(events(req.id)).toEqual([expect.objectContaining({ action: 'delivery_offer.created', from: 'PENDING', to: 'OFFERING', actorKind: 'ADMIN', actorId: STAFF })])
      expect(db.rows('auditEvent')[0]).toMatchObject({ action: 'delivery_offer.created', entityId: req.id, actorDomain: 'platform' })
    })

    it.each(['OFFERING', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'UNFULFILLED', 'FAILED_RETURNED'])('refuses a %s request', async (s) => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db, { status: s })
      expect(await codeOf(svc.offer(STAFF, req.id, 'r1'))).toBe('REQUEST_NOT_OFFERABLE')
      expect(db.rows('deliveryOffer')).toHaveLength(0)
    })

    it('unknown request is a 404', async () => {
      const { rider, svc } = setup()
      rider('r1')
      await expect(svc.offer(STAFF, 'nope', 'r1')).rejects.toBeInstanceOf(NotFoundException)
    })

    it.each([
      ['not available', { available: false }, 'RIDER_NOT_AVAILABLE'],
      ['suspended', { status: 'SUSPENDED' }, 'RIDER_NOT_AVAILABLE'],
      ['pending', { status: 'PENDING' }, 'RIDER_NOT_AVAILABLE'],
    ])('refuses a rider who is %s', async (_n, over, code) => {
      const { db, rider, svc, status } = setup()
      rider('r1', over)
      const req = seedRequest(db)
      expect(await codeOf(svc.offer(STAFF, req.id, 'r1'))).toBe(code)
      expect(status(req.id)).toBe('PENDING')
    })

    it('refuses a rider who already has an active task', async () => {
      const { db, rider, svc } = setup()
      rider('r1')
      taskRow(db, null, 'r1', { status: 'PICKED_UP' })
      const req = seedRequest(db)
      expect(await codeOf(svc.offer(STAFF, req.id, 'r1'))).toBe('RIDER_BUSY')
    })

    it('does not offer again to a rider who gave this run back (the next round)', async () => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db)
      taskRow(db, req.id, 'r1', { status: 'RELEASED', releasedByKind: 'RIDER' })
      expect(await codeOf(svc.offer(STAFF, req.id, 'r1'))).toBe('RIDER_EXCLUDED')
    })

    it('a staff-released rider can be offered again', async () => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db)
      taskRow(db, req.id, 'r1', { status: 'RELEASED', releasedByKind: 'ADMIN' })
      expect(await codeOf(svc.offer(STAFF, req.id, 'r1'))).toBe('OK')
    })

    it('a retry with the same key does nothing the second time', async () => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db)
      await svc.offer(STAFF, req.id, 'r1', 'key-12345678')
      await svc.offer(STAFF, req.id, 'r1', 'key-12345678')
      expect(db.rows('deliveryOffer')).toHaveLength(1)
    })
  })

  describe('staff override (row 6)', () => {
    it('PENDING to ACTIVE with an ACCEPTED STAFF_OVERRIDE offer, a task, the reason on the event and the audit row', async () => {
      const { db, rider, svc, status, events } = setup()
      rider('r1')
      const req = seedRequest(db)
      await svc.assignOverride(STAFF, req.id, 'r1', '  rider agreed by phone ')
      expect(status(req.id)).toBe('ACTIVE')
      expect(db.rows('deliveryOffer')[0]).toMatchObject({ status: 'ACCEPTED', acceptedBy: 'STAFF_OVERRIDE', riderId: 'r1' })
      expect(db.rows('deliveryTask')[0]).toMatchObject({ requestId: req.id, riderId: 'r1', status: 'ASSIGNED', attempt: 1, source: 'BUSINESS', createdById: 'shop-user' })
      expect(db.rows('deliveryStatusHistory')[0]).toMatchObject({ from: null, to: 'ASSIGNED', actorKind: 'ADMIN' })
      expect(events(req.id)[0]).toMatchObject({ action: 'delivery_task.assigned', note: 'rider agreed by phone' })
      expect(db.rows('auditEvent')[0]).toMatchObject({ action: 'delivery_task.assigned', reason: 'rider agreed by phone' })
      expect((db.rows('auditEvent')[0].after as Record<string, unknown>).override).toBe(true)
    })

    it('from OFFERING it withdraws the open offers', async () => {
      const { db, rider, svc, status } = setup()
      rider('r1')
      rider('r2')
      const req = seedRequest(db, { status: 'OFFERING', round: 1 })
      offerRow(db, req.id, 'r2')
      await svc.assignOverride(STAFF, req.id, 'r1', 'agreed by phone')
      expect(status(req.id)).toBe('ACTIVE')
      expect(db.rows('deliveryOffer', { riderId: 'r2' })[0].status).toBe('WITHDRAWN')
      expect(db.rows('deliveryOffer', { status: 'ACCEPTED' })).toHaveLength(1)
    })

    it.each(['ACTIVE', 'COMPLETED', 'CANCELLED', 'UNFULFILLED', 'FAILED_RETURNED'])('refuses a %s request', async (s) => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db, { status: s })
      expect(await codeOf(svc.assignOverride(STAFF, req.id, 'r1', 'reason here'))).toBe('REQUEST_NOT_ASSIGNABLE')
      expect(db.rows('deliveryTask')).toHaveLength(0)
    })

    it('refuses a busy rider and changes nothing', async () => {
      const { db, rider, svc, status } = setup()
      rider('r1')
      taskRow(db, null, 'r1', { status: 'ASSIGNED' })
      const req = seedRequest(db)
      expect(await codeOf(svc.assignOverride(STAFF, req.id, 'r1', 'reason here'))).toBe('RIDER_BUSY')
      expect(status(req.id)).toBe('PENDING')
      expect(db.rows('deliveryOffer')).toHaveLength(0)
    })

    it('two requests to one rider in parallel: one wins, the other is RIDER_BUSY', async () => {
      const { db, rider, svc } = setup()
      rider('r1')
      const a = seedRequest(db)
      const b = seedRequest(db)
      const codes = await Promise.all([svc.assignOverride(STAFF, a.id, 'r1', 'phone call'), svc.assignOverride(STAFF, b.id, 'r1', 'phone call')].map(codeOf))
      expect(codes.sort()).toEqual(['OK', 'RIDER_BUSY'])
      expect(db.rows('deliveryTask', { status: 'ASSIGNED' })).toHaveLength(1)
    })

    it('a lost partial-index race (a live task already exists) is a 409, not a 500', async () => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db)
      taskRow(db, req.id, 'r2', { status: 'ASSIGNED' }) // inconsistent state the indexes must catch
      expect(await codeOf(svc.assignOverride(STAFF, req.id, 'r1', 'reason here'))).toBe('REQUEST_CHANGED')
    })
  })

  describe('unassign (row 14)', () => {
    function assigned(over: Record<string, unknown> = {}) {
      const w = setup()
      w.rider('r1')
      const req = seedRequest(w.db, { status: 'ACTIVE' })
      const task = taskRow(w.db, req.id, 'r1', over)
      const offer = offerRow(w.db, req.id, 'r1', { status: 'ACCEPTED', acceptedBy: 'RIDER' })
      return { ...w, req, task, offer }
    }

    it.each(['ASSIGNED', 'AT_PICKUP'])('takes the run from the rider while %s: task RELEASED, offer RELEASED, request PENDING', async (s) => {
      const { db, svc, req, task, status } = assigned({ status: s })
      await svc.unassign(STAFF, req.id, 'rider is late')
      expect(db.rows('deliveryTask', { id: task.id })[0]).toMatchObject({ status: 'RELEASED', releasedReason: 'rider is late', releasedByKind: 'ADMIN' })
      expect(db.rows('deliveryOffer')[0].status).toBe('RELEASED')
      expect(status(req.id)).toBe('PENDING')
      expect(db.rows('deliveryStatusHistory')[0]).toMatchObject({ from: s, to: 'RELEASED', actorKind: 'ADMIN' })
      expect(db.rows('auditEvent').at(-1)).toMatchObject({ action: 'delivery_task.unassigned', reason: 'rider is late' })
    })

    it.each(['PICKED_UP', 'AT_DROPOFF'])('refuses after pickup (%s)', async (s) => {
      const { svc, req, status } = assigned({ status: s })
      expect(await codeOf(svc.unassign(STAFF, req.id, 'too late'))).toBe('CANNOT_RELEASE_AFTER_PICKUP')
      expect(status(req.id)).toBe('ACTIVE')
    })

    it.each(['PENDING', 'OFFERING', 'COMPLETED', 'CANCELLED'])('refuses a %s request', async (s) => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db, { status: s })
      expect(await codeOf(svc.unassign(STAFF, req.id, 'no rider'))).toBe('REQUEST_NOT_ACTIVE')
    })

    it('the released run can be offered again, and a new accept is allowed (the old accepted offer no longer counts)', async () => {
      const { db, rider, svc, req } = assigned()
      rider('r2')
      await svc.unassign(STAFF, req.id, 'rider is late')
      await svc.assignOverride(STAFF, req.id, 'r2', 'agreed by phone')
      expect(db.rows('deliveryTask', { status: 'ASSIGNED' })).toHaveLength(1)
      expect(db.rows('deliveryTask', { id: db.rows('deliveryTask', { riderId: 'r2' })[0].id })[0].attempt).toBe(2)
    })
  })

  describe('reassign (row 14)', () => {
    it('releases the first rider and assigns the second in one step', async () => {
      const { db, rider, svc, status } = setup()
      rider('r1')
      rider('r2')
      const req = seedRequest(db, { status: 'ACTIVE' })
      taskRow(db, req.id, 'r1')
      offerRow(db, req.id, 'r1', { status: 'ACCEPTED', acceptedBy: 'RIDER' })
      await svc.reassign(STAFF, req.id, 'r2', 'r1 has a flat tyre')
      expect(status(req.id)).toBe('ACTIVE')
      expect(db.rows('deliveryTask', { riderId: 'r1' })[0].status).toBe('RELEASED')
      expect(db.rows('deliveryTask', { riderId: 'r2' })[0]).toMatchObject({ status: 'ASSIGNED', attempt: 2 })
    })

    it('a busy or missing target changes nothing', async () => {
      const { db, rider, svc, status } = setup()
      rider('r1')
      rider('r2', { available: false })
      const req = seedRequest(db, { status: 'ACTIVE' })
      taskRow(db, req.id, 'r1')
      expect(await codeOf(svc.reassign(STAFF, req.id, 'r2', 'move it'))).toBe('RIDER_NOT_AVAILABLE')
      expect(await codeOf(svc.reassign(STAFF, req.id, 'r1', 'same rider'))).toBe('RIDER_BUSY')
      expect(status(req.id)).toBe('ACTIVE')
      expect(db.rows('deliveryTask', { riderId: 'r1' })[0].status).toBe('ASSIGNED')
    })
  })

  describe('accept (row 5)', () => {
    function offering(n = 1) {
      const w = setup()
      const req = seedRequest(w.db, { status: 'OFFERING', round: n })
      const riders = Array.from({ length: n }, (_, i) => {
        w.rider(`r${i + 1}`)
        return offerRow(w.db, req.id, `r${i + 1}`, { round: i + 1 })
      })
      return { ...w, req, offers: riders }
    }

    it('creates the task, accepts the offer, withdraws the others, moves the request to ACTIVE', async () => {
      const { db, svc, req, offers, status, events, riderTasks } = offering(2)
      const res = await svc.accept(riderCtx('r1'), offers[0].id)
      expect(status(req.id)).toBe('ACTIVE')
      expect(db.rows('deliveryOffer', { id: offers[0].id })[0]).toMatchObject({ status: 'ACCEPTED', acceptedBy: 'RIDER' })
      expect(db.rows('deliveryOffer', { id: offers[1].id })[0].status).toBe('WITHDRAWN')
      expect(db.rows('deliveryTask')[0]).toMatchObject({ riderId: 'r1', requestId: req.id, status: 'ASSIGNED' })
      expect(db.rows('deliveryStatusHistory')[0]).toMatchObject({ to: 'ASSIGNED', actorKind: 'RIDER', actorId: 'u-r1' })
      expect(events(req.id).at(-1)).toMatchObject({ action: 'delivery_task.assigned', actorKind: 'RIDER' })
      expect(db.rows('auditEvent').at(-1)).toMatchObject({ action: 'delivery_task.assigned', actorDomain: 'rider' })
      expect(riderTasks.get).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }), db.rows('deliveryTask')[0].id)
      expect(res.data.id).toBe(db.rows('deliveryTask')[0].id)
    })

    it('a retry by the winner (same offer) is the same task again', async () => {
      const { db, svc, offers } = offering()
      const a = await svc.accept(riderCtx('r1'), offers[0].id)
      const b = await svc.accept(riderCtx('r1'), offers[0].id)
      expect(b.data.id).toBe(a.data.id)
      expect(db.rows('deliveryTask')).toHaveLength(1)
    })

    it('the second rider to accept gets OFFER_TAKEN and nothing changes', async () => {
      const { db, svc, offers } = offering(2)
      await svc.accept(riderCtx('r1'), offers[0].id)
      const snapshot = JSON.stringify(db.data)
      expect(await codeOf(svc.accept(riderCtx('r2'), offers[1].id))).toBe('OFFER_TAKEN')
      expect(JSON.stringify(db.data)).toBe(snapshot)
    })

    it('10 riders accept at once: exactly one wins, nine get OFFER_TAKEN, one task, one accepted offer', async () => {
      const { db, svc, offers } = offering(10)
      const codes = await Promise.all(offers.map((o, i) => codeOf(svc.accept(riderCtx(`r${i + 1}`), o.id))))
      expect(codes.filter((c) => c === 'OK')).toHaveLength(1)
      expect(codes.filter((c) => c === 'OFFER_TAKEN')).toHaveLength(9)
      expect(db.rows('deliveryTask')).toHaveLength(1)
      expect(db.rows('deliveryOffer', { status: 'ACCEPTED' })).toHaveLength(1)
    })

    it('an offer that ran out is OFFER_EXPIRED; the expiry is kept and the request goes back to PENDING', async () => {
      const { db, svc, offers, req, status } = offering()
      db.rows('deliveryOffer', { id: offers[0].id })[0].expiresAt = new Date(Date.now() - 1000)
      expect(await codeOf(svc.accept(riderCtx('r1'), offers[0].id))).toBe('OFFER_EXPIRED')
      expect(db.rows('deliveryOffer')[0].status).toBe('EXPIRED')
      expect(status(req.id)).toBe('PENDING')
      expect(db.rows('deliveryTask')).toHaveLength(0)
      expect(db.rows('deliveryRequestEvent', { requestId: req.id }).at(-1)).toMatchObject({ action: 'delivery_offer.expired', actorKind: 'SYSTEM' })
    })

    it.each([
      ['DECLINED', 'OFFER_NOT_OPEN'],
      ['EXPIRED', 'OFFER_EXPIRED'],
      ['WITHDRAWN', 'OFFER_TAKEN'],
      ['RELEASED', 'OFFER_TAKEN'],
    ])('an offer that is %s answers %s', async (s, code) => {
      const { db, svc, offers } = offering()
      db.rows('deliveryOffer', { id: offers[0].id })[0].status = s
      expect(await codeOf(svc.accept(riderCtx('r1'), offers[0].id))).toBe(code)
    })

    it('a request that is no longer OFFERING (cancelled) is OFFER_TAKEN', async () => {
      const { db, svc, offers, req } = offering()
      db.rows('deliveryRequest', { id: req.id })[0].status = 'CANCELLED'
      expect(await codeOf(svc.accept(riderCtx('r1'), offers[0].id))).toBe('OFFER_TAKEN')
    })

    it('another rider cannot see or accept my offer: 404', async () => {
      const { svc, offers, rider } = offering()
      rider('r9')
      await expect(svc.accept(riderCtx('r9'), offers[0].id)).rejects.toBeInstanceOf(NotFoundException)
    })

    it('a rider with an active task gets RIDER_BUSY and no change', async () => {
      const { db, svc, offers, req, status } = offering()
      taskRow(db, null, 'r1', { status: 'AT_DROPOFF' })
      expect(await codeOf(svc.accept(riderCtx('r1'), offers[0].id))).toBe('RIDER_BUSY')
      expect(status(req.id)).toBe('OFFERING')
      expect(db.rows('deliveryOffer')[0].status).toBe('OFFERED')
    })

    it('a rider who went offline cannot accept', async () => {
      const { db, svc, offers } = offering()
      db.rows('riderProfile', { id: 'r1' })[0].available = false
      expect(await codeOf(svc.accept(riderCtx('r1'), offers[0].id))).toBe('RIDER_NOT_AVAILABLE')
    })

    it('if the one-accepted-offer index catches a race the service missed, the answer is still OFFER_TAKEN', async () => {
      const { db, svc, offers, req } = offering(2)
      offerRow(db, req.id, 'r3', { status: 'ACCEPTED', round: 9, acceptedBy: 'STAFF_OVERRIDE' })
      expect(await codeOf(svc.accept(riderCtx('r1'), offers[0].id))).toBe('OFFER_TAKEN')
      expect(db.rows('deliveryTask')).toHaveLength(0)
    })
  })

  describe('decline (row 3)', () => {
    it('DECLINED, and the request goes back to PENDING when no other offer is open', async () => {
      const w = setup()
      w.rider('r1')
      const req = seedRequest(w.db, { status: 'OFFERING' })
      const o = offerRow(w.db, req.id, 'r1')
      await w.svc.decline(riderCtx('r1'), o.id)
      expect(w.db.rows('deliveryOffer')[0]).toMatchObject({ status: 'DECLINED' })
      expect(w.status(req.id)).toBe('PENDING')
      expect(w.events(req.id).at(-1)).toMatchObject({ action: 'delivery_offer.declined', actorKind: 'RIDER', from: 'OFFERING', to: 'PENDING' })
    })

    it('stays OFFERING while another offer is open', async () => {
      const w = setup()
      w.rider('r1')
      w.rider('r2')
      const req = seedRequest(w.db, { status: 'OFFERING' })
      const o = offerRow(w.db, req.id, 'r1')
      offerRow(w.db, req.id, 'r2', { round: 2 })
      await w.svc.decline(riderCtx('r1'), o.id)
      expect(w.status(req.id)).toBe('OFFERING')
    })

    it('declining twice is fine', async () => {
      const w = setup()
      w.rider('r1')
      const req = seedRequest(w.db, { status: 'OFFERING' })
      const o = offerRow(w.db, req.id, 'r1')
      await w.svc.decline(riderCtx('r1'), o.id)
      expect(await codeOf(w.svc.decline(riderCtx('r1'), o.id))).toBe('OK')
    })

    it.each([
      ['ACCEPTED', 'OFFER_NOT_OPEN'],
      ['WITHDRAWN', 'OFFER_NOT_OPEN'],
      ['EXPIRED', 'OFFER_EXPIRED'],
    ])('an offer that is %s answers %s', async (s, code) => {
      const w = setup()
      w.rider('r1')
      const req = seedRequest(w.db, { status: 'OFFERING' })
      const o = offerRow(w.db, req.id, 'r1', { status: s })
      expect(await codeOf(w.svc.decline(riderCtx('r1'), o.id))).toBe(code)
    })

    it('an offer past its time is expired, not declined', async () => {
      const w = setup()
      w.rider('r1')
      const req = seedRequest(w.db, { status: 'OFFERING' })
      const o = offerRow(w.db, req.id, 'r1', { expiresAt: new Date(Date.now() - 5000) })
      expect(await codeOf(w.svc.decline(riderCtx('r1'), o.id))).toBe('OFFER_EXPIRED')
      expect(w.db.rows('deliveryOffer')[0].status).toBe('EXPIRED')
      expect(w.status(req.id)).toBe('PENDING')
    })
  })

  describe('release by the rider (row 13)', () => {
    function mine(over: Record<string, unknown> = {}) {
      const w = setup()
      w.rider('r1')
      const req = seedRequest(w.db, { status: 'ACTIVE' })
      const task = taskRow(w.db, req.id, 'r1', over)
      offerRow(w.db, req.id, 'r1', { status: 'ACCEPTED', acceptedBy: 'RIDER' })
      return { ...w, req, task }
    }
    const dto = { reason: 'bike broke down', clientEventId: 'evt-00000001' }

    it.each(['ASSIGNED', 'AT_PICKUP'])('gives the run back while %s: task RELEASED by RIDER, request PENDING', async (s) => {
      const { db, svc, req, task, status } = mine({ status: s })
      await svc.release(riderCtx('r1'), task.id, dto)
      expect(db.rows('deliveryTask', { id: task.id })[0]).toMatchObject({ status: 'RELEASED', releasedByKind: 'RIDER', releasedReason: 'bike broke down' })
      expect(status(req.id)).toBe('PENDING')
      expect(db.rows('deliveryStatusHistory')[0]).toMatchObject({ clientEventId: 'evt-00000001', actorKind: 'RIDER', to: 'RELEASED' })
      expect(db.rows('deliveryRequestEvent').at(-1)).toMatchObject({ action: 'delivery_task.released' })
    })

    it('the same clientEventId again changes nothing and answers the task', async () => {
      const { db, svc, task } = mine()
      await svc.release(riderCtx('r1'), task.id, dto)
      const count = db.rows('deliveryRequestEvent').length
      await expect(svc.release(riderCtx('r1'), task.id, dto)).resolves.toBeDefined()
      expect(db.rows('deliveryRequestEvent')).toHaveLength(count)
    })

    it.each(['PICKED_UP', 'AT_DROPOFF'])('refuses after pickup (%s)', async (s) => {
      const { svc, task, req, status } = mine({ status: s })
      expect(await codeOf(svc.release(riderCtx('r1'), task.id, dto))).toBe('CANNOT_RELEASE_AFTER_PICKUP')
      expect(status(req.id)).toBe('ACTIVE')
    })

    it("someone else's task is a 404", async () => {
      const { svc, task, rider } = mine()
      rider('r2')
      await expect(svc.release(riderCtx('r2'), task.id, dto)).rejects.toBeInstanceOf(NotFoundException)
    })

    it('an old task with no request is refused with a clear code', async () => {
      const w = setup()
      w.rider('r1')
      const task = taskRow(w.db, null, 'r1')
      expect(await codeOf(w.svc.release(riderCtx('r1'), task.id, dto))).toBe('REQUEST_NOT_ACTIVE')
    })
  })

  describe('expiry (row 4)', () => {
    it('expires due offers, returns the count, and a second run finds nothing', async () => {
      const w = setup()
      w.rider('r1')
      const req = seedRequest(w.db, { status: 'OFFERING' })
      offerRow(w.db, req.id, 'r1', { expiresAt: new Date(Date.now() - 1000) })
      expect(await w.svc.expireDue()).toBe(1)
      expect(w.db.rows('deliveryOffer')[0].status).toBe('EXPIRED')
      expect(w.status(req.id)).toBe('PENDING')
      expect(await w.svc.expireDue()).toBe(0)
      expect(w.db.rows('deliveryRequestEvent', { requestId: req.id })).toHaveLength(1)
      expect(w.db.rows('auditEvent')[0]).toMatchObject({ action: 'delivery_offer.expired', actorDomain: 'system' })
    })

    it('leaves offers that still have time', async () => {
      const w = setup()
      w.rider('r1')
      const req = seedRequest(w.db, { status: 'OFFERING' })
      offerRow(w.db, req.id, 'r1')
      expect(await w.svc.expireDue()).toBe(0)
      expect(w.status(req.id)).toBe('OFFERING')
    })

    it('with two open offers the request stays OFFERING until the last one runs out', async () => {
      const w = setup()
      w.rider('r1')
      w.rider('r2')
      const req = seedRequest(w.db, { status: 'OFFERING' })
      offerRow(w.db, req.id, 'r1', { expiresAt: new Date(Date.now() - 1000) })
      offerRow(w.db, req.id, 'r2', { round: 2 })
      await w.svc.expireDue()
      expect(w.status(req.id)).toBe('OFFERING')
    })

    it('does not touch an offer that was accepted in the meantime', async () => {
      const w = setup()
      w.rider('r1')
      const req = seedRequest(w.db, { status: 'ACTIVE' })
      offerRow(w.db, req.id, 'r1', { status: 'ACCEPTED', expiresAt: new Date(Date.now() - 1000) })
      expect(await w.svc.expireDue()).toBe(0)
      expect(w.status(req.id)).toBe('ACTIVE')
    })

    it('a scope limits the sweep to one request', async () => {
      const w = setup()
      w.rider('r1')
      w.rider('r2')
      const a = seedRequest(w.db, { status: 'OFFERING' })
      const b = seedRequest(w.db, { status: 'OFFERING' })
      offerRow(w.db, a.id, 'r1', { expiresAt: new Date(Date.now() - 1000) })
      offerRow(w.db, b.id, 'r2', { expiresAt: new Date(Date.now() - 1000) })
      expect(await w.svc.expireDue({ scope: { requestId: a.id } })).toBe(1)
      expect(w.status(b.id)).toBe('OFFERING')
    })

    it('the lazy check never throws', async () => {
      const w = setup()
      const svc = new DeliveryDispatchService({ deliveryOffer: { findMany: jest.fn().mockRejectedValue(new Error('db down')) } } as never, {} as never)
      await expect(svc.expireLazy({ requestId: 'x' })).resolves.toBeUndefined()
      expect(w.db).toBeDefined()
    })
  })

  describe('rider offers list', () => {
    it('shows only my open offers that have time left, without recipient data', async () => {
      const w = setup()
      w.rider('r1')
      w.rider('r2')
      const req = seedRequest(w.db, { status: 'OFFERING' })
      const open = offerRow(w.db, req.id, 'r1')
      offerRow(w.db, req.id, 'r2', { round: 2 })
      offerRow(w.db, req.id, 'r1', { round: 3, status: 'DECLINED' })
      const res = await w.svc.listOffers(riderCtx('r1'))
      expect(res.items.map((o) => o.id)).toEqual([open.id])
      expect(JSON.stringify(res)).not.toContain('Ahmed')
      expect(JSON.stringify(res)).not.toContain('+201012345678')
    })
  })
})
