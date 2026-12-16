import { DeliveryTaskStatus } from '@prisma/client'
import type { RiderEventType } from '@hawaleak/types'

/**
 * The arrows a rider may drive (delivery-platform §4). FAILED has exactly
 * one arrow, from AT_DROPOFF ("customer absent / refused"); the doc has
 * none from earlier states (a rider who cannot pick up asks the admin to
 * release the task, which is not a rider event in P7.0).
 */
export const RIDER_TRANSITIONS: Partial<
  Record<DeliveryTaskStatus, readonly RiderEventType[]>
> = {
  [DeliveryTaskStatus.ASSIGNED]: ['AT_PICKUP'],
  [DeliveryTaskStatus.AT_PICKUP]: ['PICKED_UP'],
  [DeliveryTaskStatus.PICKED_UP]: ['AT_DROPOFF'],
  [DeliveryTaskStatus.AT_DROPOFF]: ['DELIVERED', 'FAILED'],
}

export const ACTIVE_STATUSES: DeliveryTaskStatus[] = [
  DeliveryTaskStatus.ASSIGNED,
  DeliveryTaskStatus.AT_PICKUP,
  DeliveryTaskStatus.PICKED_UP,
  DeliveryTaskStatus.AT_DROPOFF,
]

export const FINISHED_STATUSES: DeliveryTaskStatus[] = [
  DeliveryTaskStatus.DELIVERED,
  DeliveryTaskStatus.FAILED,
  DeliveryTaskStatus.RETURNED,
  DeliveryTaskStatus.CANCELLED,
  DeliveryTaskStatus.RELEASED,
]

export const allowedNext = (status: DeliveryTaskStatus): RiderEventType[] => [
  ...(RIDER_TRANSITIONS[status] ?? []),
]

export const canApply = (
  status: DeliveryTaskStatus,
  type: RiderEventType,
): boolean => allowedNext(status).includes(type)

/**
 * Statuses an admin may cancel from (§4: CREATED, SEARCHING_RIDER and
 * ASSIGNED have arrows; UNASSIGNABLE and the rider's own steps are
 * included so a stuck task can always be closed). Past PICKED_UP the
 * reason matters most and only an admin can do it; the admin route
 * always requires a reason.
 */
export const ADMIN_CANCELLABLE_STATUSES: DeliveryTaskStatus[] = [
  DeliveryTaskStatus.CREATED,
  DeliveryTaskStatus.SEARCHING_RIDER,
  DeliveryTaskStatus.UNASSIGNABLE,
  ...ACTIVE_STATUSES,
]
