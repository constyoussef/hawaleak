import { NotFoundException } from '@nestjs/common'
import { DeliveryDispatchService } from './delivery-dispatch.service'
import { DeliveryRequestsService } from './delivery-requests.service'
import { codeOf, offerRow, seedRequest, seedWorld, taskRow } from './testing/delivery-fixtures'

const body = (over: Record<string, unknown> = {}) => ({
  placeId: 'p1',
  dropoff: { label: 'Building 12', lat: 30.71, lng: 31.81, note: 'Floor 3' },
  recipient: { name: 'Ahmed', phone: '010 1234 5678' },
  cargo: { description: 'Two bags', sizeClass: 'SMALL' as const },
  ...over,
})

function setup(grant: { placeIds: string[] } = { placeIds: [] }) {
  const { db, rider } = seedWorld()
  const access = {
    require: jest.fn(async (_u: string, businessId: string) => {
      if (businessId !== 'b1') throw new NotFoundException('Business not found')
      return { ...grant, businessId }
    }),
  }
  const client = db.client
  const dispatch = new DeliveryDispatchService(client as never, {} as never)
  const svc = new DeliveryRequestsService(client as never, access as never, dispatch)
  return { db, client, rider, access, svc, dispatch }
}

const KEY = 'idem-key-0001'

describe('DeliveryRequestsService', () => {
  describe('create for a shop (row 1)', () => {
    it('makes a PENDING request with a pickup snapshot, a normalised recipient phone, fee 0, an event and an audit row', async () => {
      const { db, svc, access } = setup()
      const out = await svc.createForBusiness('shop-user', 'b1', KEY, body() as never)
      expect(out.created).toBe(true)
      expect(access.require).toHaveBeenCalledWith('shop-user', 'b1', 'deliveries.request', 'p1')
      const [r] = db.rows('deliveryRequest')
      expect(r).toMatchObject({
        source: 'BUSINESS_MANUAL',
        status: 'PENDING',
        requesterUserId: 'shop-user',
        requesterBusinessId: 'b1',
        requesterPlaceId: 'p1',
        pickupPlaceId: 'p1',
        pickupLabel: 'بيتزا',
        pickupLat: 30.7,
        pickupPhone: '+201000000001',
        recipientPhone: '+201012345678',
        feeGrossPiasters: 0,
        goodsCashPiasters: 0,
        cashToCollectPiasters: 0,
        pricingRuleId: null,
        idempotencyKey: KEY,
      })
      expect(db.rows('deliveryRequestEvent')[0]).toMatchObject({ action: 'delivery_request.created', from: null, to: 'PENDING', actorKind: 'BUSINESS' })
      expect(db.rows('auditEvent')[0]).toMatchObject({ action: 'delivery_request.created', actorDomain: 'business', entityId: r.id })
      expect(out.data).toMatchObject({ id: r.id, status: 'PENDING', rider: null, feeGrossPiasters: 0, recipient: { name: 'Ahmed', phone: '+201012345678' } })
    })

    it('the same key and body again is the first response (not created)', async () => {
      const { db, svc } = setup()
      const a = await svc.createForBusiness('shop-user', 'b1', KEY, body() as never)
      const b = await svc.createForBusiness('shop-user', 'b1', KEY, body() as never)
      expect(b.created).toBe(false)
      expect(b.data.id).toBe(a.data.id)
      expect(db.rows('deliveryRequest')).toHaveLength(1)
    })

    it('the same key with another body is 409 DUPLICATE_REQUEST', async () => {
      const { db, svc } = setup()
      await svc.createForBusiness('shop-user', 'b1', KEY, body() as never)
      const other = body({ cargo: { description: 'Something else' } })
      expect(await codeOf(svc.createForBusiness('shop-user', 'b1', KEY, other as never))).toBe('DUPLICATE_REQUEST')
      expect(db.rows('deliveryRequest')).toHaveLength(1)
    })

    it('two parallel creates with one key make one request', async () => {
      const { db, svc } = setup()
      const [a, b] = await Promise.all([svc.createForBusiness('shop-user', 'b1', KEY, body() as never), svc.createForBusiness('shop-user', 'b1', KEY, body() as never)])
      expect(db.rows('deliveryRequest')).toHaveLength(1)
      expect([a.created, b.created].sort()).toEqual([false, true])
    })

    it('another user may reuse the key', async () => {
      const { db, svc } = setup()
      await svc.createForBusiness('shop-user', 'b1', KEY, body() as never)
      await svc.createForBusiness('other-user', 'b1', KEY, body() as never)
      expect(db.rows('deliveryRequest')).toHaveLength(2)
    })

    it('a lost idempotency race inside the insert becomes a replay, not a 500', async () => {
      const { db, client, svc } = setup()
      const first = await svc.createForBusiness('shop-user', 'b1', KEY, body() as never)
      // The early lookup misses (the winner had not committed yet), so the insert hits the unique index.
      jest.spyOn(client.deliveryRequest, 'findUnique').mockResolvedValueOnce(null)
      const again = await svc.createForBusiness('shop-user', 'b1', KEY, body() as never)
      expect(again).toMatchObject({ created: false, data: { id: first.data.id } })
      expect(db.rows('deliveryRequest')).toHaveLength(1)
    })

    it('goods cash is refused until the shop has the cash opt-in (phase 6)', async () => {
      const { db, svc } = setup()
      expect(await codeOf(svc.createForBusiness('shop-user', 'b1', KEY, body({ goodsCashPiasters: 12000 }) as never))).toBe('GOODS_CASH_NOT_ALLOWED')
      expect(db.rows('deliveryRequest')).toHaveLength(0)
    })

    it('refuses a pharmacy branch (no medicine is delivered) and still serves other types', async () => {
      const { db, svc } = setup()
      db.rows('place')[0].type = 'PHARMACY'
      expect(await codeOf(svc.createForBusiness('shop-user', 'b1', KEY, body() as never))).toBe('PHARMACY_NOT_DELIVERABLE')
      expect(db.rows('deliveryRequest')).toHaveLength(0)
      db.rows('place')[0].type = 'RESTAURANT'
      expect((await svc.createForBusiness('shop-user', 'b1', KEY, body() as never)).created).toBe(true)
    })

    it.each([
      ['a branch that is not active', { branchStatus: 'TEMPORARILY_CLOSED' }, 'BRANCH_NOT_ACTIVE'],
      ['a business that is not verified', { business: { status: 'ACTIVE', verification: 'UNVERIFIED' } }, 'BUSINESS_NOT_VERIFIED'],
      ['a business that is not active', { business: { status: 'SUSPENDED', verification: 'VERIFIED' } }, 'BUSINESS_NOT_ACTIVE'],
    ])('refuses %s', async (_n, over, code) => {
      const { db, svc } = setup()
      Object.assign(db.rows('place')[0], over)
      expect(await codeOf(svc.createForBusiness('shop-user', 'b1', KEY, body() as never))).toBe(code)
      expect(db.rows('deliveryRequest')).toHaveLength(0)
    })

    it("a branch of another business is a 404, and so is a member without the permission", async () => {
      const { db, svc, access } = setup()
      db.rows('place')[0].businessId = 'b2'
      await expect(svc.createForBusiness('shop-user', 'b1', KEY, body() as never)).rejects.toBeInstanceOf(NotFoundException)
      access.require.mockRejectedValueOnce(new NotFoundException('Business not found'))
      await expect(svc.createForBusiness('viewer', 'b1', KEY, body() as never)).rejects.toBeInstanceOf(NotFoundException)
      expect(db.rows('deliveryRequest')).toHaveLength(0)
    })

    it('a bad recipient phone is a 400', async () => {
      const { svc } = setup()
      await expect(svc.createForBusiness('shop-user', 'b1', KEY, body({ recipient: { name: 'A', phone: '12345' } }) as never)).rejects.toThrow('Invalid phone')
    })
  })

  describe('create by staff', () => {
    it('is source ADMIN, no business and no requester branch', async () => {
      const { db, svc } = setup()
      const out = await svc.createForAdmin('staff1', { pickupPlaceId: 'p1', dropoff: body().dropoff, recipient: body().recipient, cargo: body().cargo } as never)
      expect(out.created).toBe(true)
      expect(db.rows('deliveryRequest')[0]).toMatchObject({ source: 'ADMIN', requesterUserId: 'staff1', requesterBusinessId: null, requesterPlaceId: null, pickupPlaceId: 'p1' })
      expect(db.rows('deliveryRequestEvent')[0]).toMatchObject({ actorKind: 'ADMIN' })
    })

    it('an unknown pickup place is a 400', async () => {
      const { svc } = setup()
      await expect(svc.createForAdmin('staff1', { pickupPlaceId: 'nope', dropoff: body().dropoff, recipient: body().recipient, cargo: body().cargo } as never)).rejects.toMatchObject({ status: 400 })
    })
  })

  describe('read (the shop)', () => {
    it("another business's request is a 404", async () => {
      const { db, svc } = setup()
      const mine = seedRequest(db)
      const theirs = seedRequest(db, { requesterBusinessId: 'b2', requesterPlaceId: 'p9' })
      await expect(svc.getForBusiness('shop-user', 'b1', theirs.id)).rejects.toBeInstanceOf(NotFoundException)
      await expect(svc.getForBusiness('shop-user', 'b2', mine.id)).rejects.toBeInstanceOf(NotFoundException) // access refuses b2
    })

    it('a branch-limited member does not see other branches, in a list or by id', async () => {
      const { db, svc } = setup({ placeIds: ['p1'] })
      const ok = seedRequest(db)
      const other = seedRequest(db, { requesterPlaceId: 'p2' })
      const list = await svc.listForBusiness('shop-user', 'b1', { page: 1, pageSize: 20 })
      expect(list.items.map((i) => i.id)).toEqual([ok.id])
      await expect(svc.getForBusiness('shop-user', 'b1', other.id)).rejects.toBeInstanceOf(NotFoundException)
      const asked = await svc.listForBusiness('shop-user', 'b1', { page: 1, pageSize: 20, placeId: 'p2' })
      expect(asked.items).toEqual([])
    })

    it('shows the rider first name and no rider phone, and staff-only notes stay hidden', async () => {
      const { db, rider, svc } = setup()
      rider('r1', { displayName: 'Omar Hassan', phone: '+201099999999' })
      const req = seedRequest(db, { status: 'ACTIVE' })
      taskRow(db, req.id, 'r1')
      db.put('deliveryRequestEvent', { requestId: req.id, from: 'PENDING', to: 'ACTIVE', action: 'delivery_task.assigned', actorKind: 'ADMIN', actorId: 's', note: 'rider agreed by phone', at: new Date() })
      db.put('deliveryRequestEvent', { requestId: req.id, from: null, to: 'PENDING', action: 'delivery_request.created', actorKind: 'BUSINESS', actorId: 'u', note: 'my own note', at: new Date() })
      const { data } = await svc.getForBusiness('shop-user', 'b1', req.id)
      expect(data.rider).toEqual({ firstName: 'Omar', vehicleType: null })
      const text = JSON.stringify(data)
      expect(text).not.toContain('Hassan')
      expect(text).not.toContain('+2010999')
      expect(text).not.toContain('rider agreed by phone')
      expect(text).toContain('my own note')
      expect(data.timeline).toHaveLength(2)
    })

    it('a masked recipient is null', async () => {
      const { db, svc } = setup()
      const req = seedRequest(db, { recipientName: null, recipientPhone: null, recipientMaskedAt: new Date() })
      expect((await svc.getForBusiness('shop-user', 'b1', req.id)).data.recipient).toBeNull()
    })

    it('reading expires an offer that ran out first (lazy expiry)', async () => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'OFFERING' })
      offerRow(db, req.id, 'r1', { expiresAt: new Date(Date.now() - 1000) })
      const { data } = await svc.getForBusiness('shop-user', 'b1', req.id)
      expect(data.status).toBe('PENDING')
    })

    it('lists with a status filter', async () => {
      const { db, svc } = setup()
      seedRequest(db)
      seedRequest(db, { status: 'CANCELLED' })
      const list = await svc.listForBusiness('shop-user', 'b1', { page: 1, pageSize: 20, status: 'CANCELLED' })
      expect(list.total).toBe(1)
    })
  })

  describe('cancel by the shop (row 16)', () => {
    it('PENDING: cancelled with the reason, an event and an audit row', async () => {
      const { db, svc } = setup()
      const req = seedRequest(db)
      const out = await svc.cancelForBusiness('shop-user', 'b1', req.id, ' changed my mind ')
      expect(out.data.status).toBe('CANCELLED')
      expect(db.rows('deliveryRequest')[0]).toMatchObject({ status: 'CANCELLED', cancelReason: 'changed my mind', cancelledByKind: 'BUSINESS' })
      expect(db.rows('deliveryRequest')[0].cancelledAt).toBeInstanceOf(Date)
      expect(db.rows('deliveryRequestEvent').at(-1)).toMatchObject({ action: 'delivery_request.cancelled', actorKind: 'BUSINESS', from: 'PENDING', to: 'CANCELLED' })
      expect(db.rows('auditEvent').at(-1)).toMatchObject({ action: 'delivery_request.cancelled', reason: 'changed my mind' })
    })

    it('OFFERING: the open offers are withdrawn', async () => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'OFFERING' })
      offerRow(db, req.id, 'r1')
      await svc.cancelForBusiness('shop-user', 'b1', req.id, 'no longer needed')
      expect(db.rows('deliveryOffer')[0].status).toBe('WITHDRAWN')
    })

    it.each(['ASSIGNED', 'AT_PICKUP'])('ACTIVE and %s: the task is cancelled too', async (s) => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'ACTIVE' })
      const t = taskRow(db, req.id, 'r1', { status: s })
      await svc.cancelForBusiness('shop-user', 'b1', req.id, 'no longer needed')
      expect(db.rows('deliveryTask', { id: t.id })[0]).toMatchObject({ status: 'CANCELLED', cancelReason: 'no longer needed' })
      expect(db.rows('deliveryStatusHistory')[0]).toMatchObject({ from: s, to: 'CANCELLED', actorKind: 'BUSINESS' })
    })

    it.each(['PICKED_UP', 'AT_DROPOFF'])('after pickup (%s) it is 409 CANNOT_CANCEL_AFTER_PICKUP and nothing changes', async (s) => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'ACTIVE' })
      taskRow(db, req.id, 'r1', { status: s })
      expect(await codeOf(svc.cancelForBusiness('shop-user', 'b1', req.id, 'too late now'))).toBe('CANNOT_CANCEL_AFTER_PICKUP')
      expect(db.rows('deliveryRequest')[0].status).toBe('ACTIVE')
      expect(db.rows('deliveryTask')[0].status).toBe(s)
    })

    it('after a failed attempt it is also refused (the goods left the shop)', async () => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'ACTIVE' })
      taskRow(db, req.id, 'r1', { status: 'FAILED' })
      expect(await codeOf(svc.cancelForBusiness('shop-user', 'b1', req.id, 'too late now'))).toBe('CANNOT_CANCEL_AFTER_PICKUP')
    })

    it.each(['COMPLETED', 'UNFULFILLED', 'FAILED_RETURNED'])('a %s request is REQUEST_FINISHED', async (s) => {
      const { db, svc } = setup()
      const req = seedRequest(db, { status: s })
      expect(await codeOf(svc.cancelForBusiness('shop-user', 'b1', req.id, 'whatever'))).toBe('REQUEST_FINISHED')
    })

    it('cancelling twice is fine and writes one event', async () => {
      const { db, svc } = setup()
      const req = seedRequest(db)
      await svc.cancelForBusiness('shop-user', 'b1', req.id, 'changed my mind')
      await svc.cancelForBusiness('shop-user', 'b1', req.id, 'changed my mind')
      expect(db.rows('deliveryRequestEvent', { action: 'delivery_request.cancelled' })).toHaveLength(1)
    })

    it("another business's request is a 404 and a member without deliveries.cancel on the branch is a 404", async () => {
      const { db, svc, access } = setup()
      const theirs = seedRequest(db, { requesterBusinessId: 'b2', requesterPlaceId: 'p9' })
      await expect(svc.cancelForBusiness('shop-user', 'b1', theirs.id, 'not mine')).rejects.toBeInstanceOf(NotFoundException)
      const mine = seedRequest(db)
      access.require.mockRejectedValueOnce(new NotFoundException('Business not found'))
      await expect(svc.cancelForBusiness('viewer', 'b1', mine.id, 'not allowed')).rejects.toBeInstanceOf(NotFoundException)
      expect(db.rows('deliveryRequest', { id: mine.id })[0].status).toBe('PENDING')
    })
  })

  describe('cancel by staff (row 18)', () => {
    it.each(['PICKED_UP', 'AT_DROPOFF', 'ASSIGNED'])('cancels an ACTIVE request even when the task is %s', async (s) => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'ACTIVE' })
      taskRow(db, req.id, 'r1', { status: s })
      const out = await svc.cancelForAdmin('staff1', req.id, 'shop called, customer left')
      expect(out.data.status).toBe('CANCELLED')
      expect(db.rows('deliveryTask')[0]).toMatchObject({ status: 'CANCELLED', cancelReason: 'shop called, customer left' })
      expect(db.rows('deliveryRequest')[0]).toMatchObject({ cancelledByKind: 'ADMIN' })
      expect(db.rows('auditEvent').at(-1)).toMatchObject({ actorDomain: 'platform', reason: 'shop called, customer left' })
    })

    it('a retry with the same key writes one event', async () => {
      const { db, svc } = setup()
      const req = seedRequest(db)
      await svc.cancelForAdmin('staff1', req.id, 'a good reason', 'cancel-key-1')
      await svc.cancelForAdmin('staff1', req.id, 'a good reason', 'cancel-key-1')
      expect(db.rows('deliveryRequestEvent', { action: 'delivery_request.cancelled' })).toHaveLength(1)
    })

    it('an unknown request is a 404', async () => {
      const { svc } = setup()
      await expect(svc.cancelForAdmin('staff1', 'nope', 'a good reason')).rejects.toBeInstanceOf(NotFoundException)
    })
  })

  describe('read (staff)', () => {
    it('the detail has the timeline with notes and every offer', async () => {
      const { db, rider, svc } = setup()
      rider('r1')
      const req = seedRequest(db, { status: 'OFFERING' })
      offerRow(db, req.id, 'r1')
      db.put('deliveryRequestEvent', { requestId: req.id, from: 'PENDING', to: 'OFFERING', action: 'delivery_offer.created', actorKind: 'ADMIN', actorId: 's', note: 'staff note', at: new Date() })
      const { data } = await svc.getForAdmin(req.id)
      expect(data.offers).toEqual([expect.objectContaining({ riderId: 'r1', status: 'OFFERED', riderName: 'Rider r1 Last' })])
      expect(data.timeline?.[0].note).toBe('staff note')
      expect(data.requesterUserId).toBe('shop-user')
    })

    it('lists with filters', async () => {
      const { db, svc } = setup()
      seedRequest(db)
      seedRequest(db, { requesterBusinessId: 'b2' })
      const list = await svc.listForAdmin({ page: 1, pageSize: 20, businessId: 'b2' })
      expect(list.total).toBe(1)
    })
  })
})
