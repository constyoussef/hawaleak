import { RiderTasksService } from './rider-tasks.service'
import { AdminDeliveryService } from './admin-delivery.service'
import { riderCtx, seedRequest, seedWorld, taskRow } from './testing/delivery-fixtures'

/** The rider and old admin task routes on a task that belongs to a delivery request (phase 1). */
function setup(taskStatus: string) {
  const { db, rider } = seedWorld()
  rider('r1')
  const req = seedRequest(db, { status: 'ACTIVE' })
  const task = taskRow(db, req.id, 'r1', { status: taskStatus })
  const client = db.client
  return { db, req, task, riders: new RiderTasksService(client as never), admin: new AdminDeliveryService(client as never) }
}

const evt = (type: string) => ({ type, clientEventId: `evt-${type}-0001`, deviceAt: new Date().toISOString() }) as never

describe('rider task view with a request (API v2)', () => {
  it.each(['ASSIGNED', 'AT_PICKUP'])('hides the recipient while %s and offers release', async (s) => {
    const { riders, task } = setup(s)
    const { data } = await riders.get(riderCtx('r1'), task.id)
    expect(data.recipient).toBeNull()
    expect(data.canRelease).toBe(true)
    expect(data.request).toMatchObject({ feeGrossPiasters: 0, cargo: { description: 'Two bags', sizeClass: 'SMALL' } })
    expect(JSON.stringify(data)).not.toContain('Ahmed')
    expect(JSON.stringify(data)).not.toContain('+201012345678')
  })

  it.each(['PICKED_UP', 'AT_DROPOFF'])('shows the recipient while %s, and no release', async (s) => {
    const { riders, task } = setup(s)
    const { data } = await riders.get(riderCtx('r1'), task.id)
    expect(data.recipient).toEqual({ name: 'Ahmed', phone: '+201012345678' })
    expect(data.canRelease).toBe(false)
  })

  it('hides a masked recipient even while PICKED_UP', async () => {
    const { riders, task, db } = setup('PICKED_UP')
    Object.assign(db.rows('deliveryRequest')[0], { recipientName: null, recipientPhone: null, recipientMaskedAt: new Date() })
    expect((await riders.get(riderCtx('r1'), task.id)).data.recipient).toBeNull()
  })

  it('another rider gets a 404 for the task', async () => {
    const { riders, task, db } = setup('PICKED_UP')
    db.put('riderProfile', { id: 'r2', userId: 'u-r2', displayName: 'R2', status: 'ACTIVE', available: true })
    await expect(riders.get(riderCtx('r2'), task.id)).rejects.toThrow('Task not found')
  })

  it('a task from before requests has none of the new fields', async () => {
    const { riders, db } = setup('ASSIGNED')
    const old = taskRow(db, null, 'r2', { status: 'ASSIGNED' })
    db.put('riderProfile', { id: 'r2', userId: 'u-r2', displayName: 'R2', status: 'ACTIVE', available: true })
    const { data } = await riders.get(riderCtx('r2'), old.id)
    expect(data).not.toHaveProperty('request')
    expect(data).not.toHaveProperty('canRelease')
  })
})

describe('rider events on a request task', () => {
  it('PICKED_UP and DELIVERED stamp the task and DELIVERED completes the request', async () => {
    const { riders, task, db, req } = setup('AT_DROPOFF')
    await riders.event(riderCtx('r1'), task.id, evt('DELIVERED'))
    expect(db.rows('deliveryTask', { id: task.id })[0]).toMatchObject({ status: 'DELIVERED' })
    expect(db.rows('deliveryTask', { id: task.id })[0].deliveredAt).toBeInstanceOf(Date)
    expect(db.rows('deliveryRequest', { id: req.id })[0].status).toBe('COMPLETED')
    expect(db.rows('deliveryRequestEvent').at(-1)).toMatchObject({ action: 'delivery.completed', from: 'ACTIVE', to: 'COMPLETED', actorKind: 'RIDER' })
  })

  it('PICKED_UP keeps the request ACTIVE and stamps pickedUpAt', async () => {
    const { riders, task, db, req } = setup('AT_PICKUP')
    await riders.event(riderCtx('r1'), task.id, evt('PICKED_UP'))
    expect(db.rows('deliveryTask', { id: task.id })[0].pickedUpAt).toBeInstanceOf(Date)
    expect(db.rows('deliveryRequest', { id: req.id })[0].status).toBe('ACTIVE')
  })

  it('a released task accepts no more events (flagged, 409)', async () => {
    const { riders, task } = setup('RELEASED')
    await expect(riders.event(riderCtx('r1'), task.id, evt('AT_PICKUP'))).rejects.toMatchObject({ status: 409 })
  })
})

describe('old admin task routes on a request task', () => {
  it('cancel takes the request with it', async () => {
    const { admin, task, db, req } = setup('PICKED_UP')
    await admin.cancel(task.id, { reason: 'customer gone' }, 'staff1')
    expect(db.rows('deliveryTask', { id: task.id })[0].status).toBe('CANCELLED')
    expect(db.rows('deliveryRequest', { id: req.id })[0]).toMatchObject({ status: 'CANCELLED', cancelledByKind: 'ADMIN', cancelReason: 'customer gone' })
  })

  it('returned moves a FAILED task and its request to the returned end state', async () => {
    const { admin, task, db, req } = setup('FAILED')
    await admin.returned(task.id, { note: 'back at the shop' }, 'staff1')
    expect(db.rows('deliveryTask', { id: task.id })[0].status).toBe('RETURNED')
    expect(db.rows('deliveryRequest', { id: req.id })[0].status).toBe('FAILED_RETURNED')
  })
})
