import type { LocaleCode } from '@hawaleak/i18n'
import type { BusinessRole } from '@hawaleak/types'
import { getTeam } from '@/i18n/team'

/** A member's role as the owner reads it (catalogue: `src/i18n/team.ts`). */
export const roleLabel = (role: BusinessRole, locale?: LocaleCode): string =>
  (getTeam(locale).roles as Record<string, string>)[role] ?? role

/**
 * Roles that may edit a branch (info, hours, open/closed, doctors):
 * the "Edit branch info" row of the role table in identity-access.md.
 * The API decides (branch.edit); this only hides controls that cannot work.
 */
const BRANCH_EDITORS: readonly BusinessRole[] = ['OWNER', 'ADMIN', 'BRANCH_MANAGER', 'EDITOR']
export const canEditBranch = (role: BusinessRole): boolean => BRANCH_EDITORS.includes(role)
