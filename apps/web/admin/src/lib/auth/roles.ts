import { UserRole } from '@hawaleak/types'

/** Roles that may sign in to the admin panel at all. */
export const STAFF_ROLES = [UserRole.ADMIN, UserRole.DATA_ENTRY] as const
export type StaffRole = (typeof STAFF_ROLES)[number]

/** Where each role lands after login / when it hits a route it can't see. */
export function homeFor(role: StaffRole): '/dashboard' | '/entry' {
  return role === UserRole.ADMIN ? '/dashboard' : '/entry'
}

/** First path segment after the locale that DATA_ENTRY may open. */
export const DATA_ENTRY_SECTIONS = ['entry']
