import { TransferStatus } from '@prisma/client'

/**
 * The ownership transfer state machine (P2.9, business-lifecycle §5), one
 * table for every route and the scheduled job, so they can't disagree.
 * COMPLETED and CANCELLED are final.
 *
 * Each ACTION is one way to move; who may do it is checked by the route
 * (owner, recipient, platform) or is the system (the job).
 */
export type TransferAction =
  | 'accept' // the recipient accepts
  | 'object' // either side objects
  | 'cancel' // the Owner cancels, or the platform
  | 'expire' // job: 7 days without acceptance
  | 'complete' // job: cooling-off over; or the platform decides for the transfer
  | 'platformCancel' // platform: cancels, or decides against a dispute

const S = TransferStatus

export const TRANSFER_ACTIONS: Record<
  TransferAction,
  { from: readonly TransferStatus[]; to: TransferStatus }
> = {
  accept: { from: [S.REQUESTED], to: S.ACCEPTED },
  object: { from: [S.REQUESTED, S.ACCEPTED], to: S.DISPUTED },
  cancel: { from: [S.REQUESTED], to: S.CANCELLED },
  expire: { from: [S.REQUESTED], to: S.CANCELLED },
  complete: { from: [S.ACCEPTED, S.DISPUTED], to: S.COMPLETED },
  platformCancel: { from: [S.REQUESTED, S.ACCEPTED, S.DISPUTED], to: S.CANCELLED },
}

/** Which status a transfer may move to from each status (the union of the actions). */
const ALLOWED: Record<TransferStatus, readonly TransferStatus[]> = {
  [S.REQUESTED]: [S.ACCEPTED, S.DISPUTED, S.CANCELLED],
  [S.ACCEPTED]: [S.COMPLETED, S.DISPUTED, S.CANCELLED],
  [S.DISPUTED]: [S.COMPLETED, S.CANCELLED],
  [S.COMPLETED]: [],
  [S.CANCELLED]: [],
}

export const canMoveTransfer = (from: TransferStatus, to: TransferStatus): boolean =>
  ALLOWED[from].includes(to)

export const canDoTransfer = (status: TransferStatus, action: TransferAction): boolean =>
  TRANSFER_ACTIONS[action].from.includes(status)

/** The statuses an action may start from (for guarded updates). */
export const fromOf = (action: TransferAction): TransferStatus[] => [
  ...TRANSFER_ACTIONS[action].from,
]

/** A transfer still in play: a business may have at most one. */
export const OPEN_TRANSFER_STATUSES: TransferStatus[] = [S.REQUESTED, S.ACCEPTED, S.DISPUTED]

export const COOLING_OFF_HOURS_DEFAULT = 72
export const REQUEST_EXPIRY_DAYS = 7

/** `TRANSFER_COOLING_OFF_HOURS` (the e2e test shortens it); a bad value falls back to 72. */
export function coolingOffMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.TRANSFER_COOLING_OFF_HOURS?.trim()
  const hours = raw ? Number(raw) : NaN
  return (Number.isFinite(hours) && hours >= 0 ? hours : COOLING_OFF_HOURS_DEFAULT) * 3_600_000
}

export const requestExpiryMs = () => REQUEST_EXPIRY_DAYS * 86_400_000
