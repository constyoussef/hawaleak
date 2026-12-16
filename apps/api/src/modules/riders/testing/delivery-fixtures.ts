import { FakeDeliveryDb } from './fake-delivery-db'

export const NOW = new Date('2026-12-16T10:00:00Z')

/** A fake database with one verified business, one active branch and a few riders. */
export function seedWorld() {
  const db = new FakeDeliveryDb()
  db.put('place', {
    id: 'p1',
    name: 'Pizza',
    nameAr: 'بيتزا',
    lat: 30.7,
    lng: 31.8,
    phone: '+201000000001',
    address: '1 Main St',
    businessId: 'b1',
    branchStatus: 'ACTIVE',
    business: { status: 'ACTIVE', verification: 'VERIFIED' },
  })
  const rider = (id: string, over: Record<string, unknown> = {}) =>
    db.put('riderProfile', { id, userId: `u-${id}`, displayName: `Rider ${id} Last`, status: 'ACTIVE', available: true, ...over })
  return { db, rider }
}

/** A request row as the services read it, PENDING by default. */
export function seedRequest(db: FakeDeliveryDb, over: Record<string, unknown> = {}) {
  return db.put('deliveryRequest', {
    source: 'BUSINESS_MANUAL',
    requesterUserId: 'shop-user',
    requesterBusinessId: 'b1',
    requesterPlaceId: 'p1',
    pickupPlaceId: 'p1',
    pickupLabel: 'بيتزا',
    pickupLat: 30.7,
    pickupLng: 31.8,
    pickupPhone: '+201000000001',
    dropoffLabel: 'Building 12',
    dropoffLat: 30.71,
    dropoffLng: 31.81,
    recipientName: 'Ahmed',
    recipientPhone: '+201012345678',
    cargoDescription: 'Two bags',
    status: 'PENDING',
    version: 0,
    round: 0,
    sizeClass: 'SMALL',
    feeGrossPiasters: 0,
    goodsCashPiasters: 0,
    cashToCollectPiasters: 0,
    feePayer: 'CUSTOMER_CASH',
    createdAt: NOW,
    recipientMaskedAt: null,
    cancelledAt: null,
    cancelReason: null,
    pricingRuleId: null,
    idempotencyKey: null,
    idempotencyHash: null,
    dropoffAddressText: null,
    dropoffNote: null,
    ...over,
  })
}

export const offerRow = (db: FakeDeliveryDb, requestId: string, riderId: string, over: Record<string, unknown> = {}) =>
  db.put('deliveryOffer', {
    requestId,
    riderId,
    round: 1,
    status: 'OFFERED',
    offeredAt: new Date(Date.now() - 1000),
    expiresAt: new Date(Date.now() + 60_000),
    respondedAt: null,
    acceptedBy: null,
    ...over,
  })

export const taskRow = (db: FakeDeliveryDb, requestId: string | null, riderId: string | null, over: Record<string, unknown> = {}) =>
  db.put('deliveryTask', {
    requestId,
    riderId,
    status: 'ASSIGNED',
    version: 0,
    attempt: 1,
    source: 'BUSINESS',
    pickupPlaceId: 'p1',
    dropoffLabel: 'Building 12',
    dropoffLat: 30.71,
    dropoffLng: 31.81,
    createdById: 'shop-user',
    createdAt: NOW,
    updatedAt: NOW,
    failReason: null,
    cancelReason: null,
    releasedReason: null,
    releasedByKind: null,
    ...over,
  })

export const riderCtx = (id: string) => ({ id, userId: `u-${id}`, displayName: `Rider ${id}`, mustChangePassword: false })

/** The code of a Nest HttpException body, or the error message. */
export async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p
    return 'OK'
  } catch (e) {
    const body = (e as { getResponse?: () => unknown }).getResponse?.()
    return typeof body === 'object' && body && 'code' in body ? String((body as { code: unknown }).code) : String((e as Error).message)
  }
}
