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
