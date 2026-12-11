import type { BusinessRole } from '@hawaleak/types'

/** A member's role as the owner reads it. */
export const ROLE_AR: Record<BusinessRole, string> = {
  OWNER: 'صاحب النشاط',
  ADMIN: 'مدير',
  BRANCH_MANAGER: 'مدير فرع',
  EDITOR: 'محرّر',
  STAFF: 'موظف',
  VIEWER: 'مشاهدة فقط',
}

export const roleLabel = (role: BusinessRole): string => ROLE_AR[role] ?? role

/**
 * Roles that may edit a branch (info, hours, open/closed, doctors):
 * the "Edit branch info" row of the role table in identity-access.md.
 * The API decides (branch.edit); this only hides controls that cannot work.
 */
const BRANCH_EDITORS: readonly BusinessRole[] = ['OWNER', 'ADMIN', 'BRANCH_MANAGER', 'EDITOR']
export const canEditBranch = (role: BusinessRole): boolean => BRANCH_EDITORS.includes(role)
