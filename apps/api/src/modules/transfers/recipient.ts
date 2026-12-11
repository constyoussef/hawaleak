import { Prisma, UserRole } from '@prisma/client'
import { STAFF_ROLES } from '../auth/permissions'
import { normalizePhone } from '../auth/phone'
import { unprocessable } from './transfer-errors'

/** One message for "no such account" and "a staff account", so roles don't leak. */
export const RECIPIENT_NOT_FOUND_MESSAGE = 'No account with this phone number can receive the business'

/**
 * The account a transfer goes to, found by phone. It must already exist, must
 * not be staff, and must not be the one handing over (`exceptUserId`).
 * Staff and unknown numbers get the same answer.
 */
export async function resolveRecipient(
  db: Pick<Prisma.TransactionClient, 'user'>,
  toPhone: string,
  exceptUserId: string | null,
): Promise<{ id: string; role: UserRole }> {
  let phone: string
  try {
    phone = normalizePhone(toPhone)
  } catch {
    throw unprocessable('RECIPIENT_INVALID', 'This is not a valid phone number')
  }
  const user = await db.user.findUnique({ where: { phone }, select: { id: true, role: true } })
  if (!user || STAFF_ROLES.includes(user.role))
    throw unprocessable('RECIPIENT_NOT_FOUND', RECIPIENT_NOT_FOUND_MESSAGE)
  if (user.id === exceptUserId)
    throw unprocessable('RECIPIENT_INVALID', 'The business can not be transferred to its own Owner')
  return user
}
