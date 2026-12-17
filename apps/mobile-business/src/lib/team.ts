import axios from 'axios'
import { Linking, Share } from 'react-native'
import type {
  BusinessBranch,
  BusinessDetail,
  BusinessMember,
  BusinessRole,
  CreateInviteInput,
  InviteResponse,
  UpdateMemberInput,
} from '@hawaleak/types'
import type { LocaleCode } from '@hawaleak/i18n'
import { getTeam } from '@/i18n/team'
import { api } from '@/lib/auth'
import { roleLabel } from '@/lib/roles'

/** Roles an invite or a role change can give; Owner moves only by ownership transfer. */
export type AssignableRole = Exclude<BusinessRole, 'OWNER'>
export const ASSIGNABLE_ROLES: readonly AssignableRole[] = [
  'ADMIN',
  'BRANCH_MANAGER',
  'EDITOR',
  'STAFF',
  'VIEWER',
]
/** Roles that can be limited to some branches (BRANCH_LIMITED_ROLES in the API). */
const BRANCH_LIMITED: readonly BusinessRole[] = [
  'BRANCH_MANAGER',
  'EDITOR',
  'STAFF',
]
export const canLimitBranches = (role: BusinessRole): boolean =>
  BRANCH_LIMITED.includes(role)

/** Who sees the team list, invites, changes roles and removes (members.manage, roles.change). */
export const canManageMembers = (role: BusinessRole): boolean =>
  role === 'OWNER' || role === 'ADMIN'
/** Edit the business profile (business.edit). */
export const canEditProfile = (role: BusinessRole): boolean =>
  role === 'OWNER' || role === 'ADMIN'
/** Hide, unhide, archive (business.hide, business.archive): Owner only. */
export const canOwnBusiness = (role: BusinessRole): boolean => role === 'OWNER'

/** Arabic team strings, kept for tests; screens use `teamText(locale)`. */
export const TEAM_TEXT = getTeam('ar').text

/** Team strings in the active language (catalogue: `src/i18n/team.ts`). */
export const teamText = (locale?: LocaleCode) => getTeam(locale).text

export const removeMessage = (phone: string, locale?: LocaleCode) =>
  getTeam(locale).removeMessage({ phone })

/** Branch names of a member; empty limit means every branch. */
export function memberBranchNames(
  placeIds: readonly string[],
  branches: readonly BusinessBranch[],
  locale?: LocaleCode,
): string {
  const t = getTeam(locale)
  if (placeIds.length === 0) return t.text.allBranches
  return placeIds
    .map((id) => {
      const b = branches.find((x) => x.id === id)
      return b ? b.nameAr || b.name : null
    })
    .filter((n): n is string => !!n)
    .join(t.listSeparator)
}

export const nameOf = (b: { name: string; nameAr: string | null }): string =>
  b.nameAr || b.name

/** The message the invitee gets, with the code and how to use it, in the sender's language. */
export function inviteMessage(args: {
  businessName: string
  role: BusinessRole
  code: string
  locale?: LocaleCode
}): string {
  const inv = getTeam(args.locale).invite
  return [
    inv.intro({ business: args.businessName, role: roleLabel(args.role, args.locale) }),
    inv.code({ code: args.code }),
    inv.steps,
    inv.expiry,
  ].join('\n')
}

export const whatsappUrl = (text: string) =>
  `whatsapp://send?text=${encodeURIComponent(text)}`
export const whatsappWebUrl = (text: string) =>
  `https://wa.me/?text=${encodeURIComponent(text)}`

/** Open WhatsApp with the text; the web link when the app is not installed. */
export async function shareOnWhatsApp(text: string): Promise<void> {
  try {
    await Linking.openURL(whatsappUrl(text))
  } catch {
    await Linking.openURL(whatsappWebUrl(text))
  }
}

/** The system share sheet (it also offers "copy"). */
export async function shareText(text: string): Promise<void> {
  await Share.share({ message: text })
}

export type TeamErrorContext = 'member' | 'business'

/** Message for a failed team or profile call; 409 is a stale version unless the API says Owner. */
export function teamErrorMessage(
  e: unknown,
  ctx: TeamErrorContext = 'member',
  locale?: LocaleCode,
): string {
  const TEAM_TEXT = getTeam(locale).text
  if (!axios.isAxiosError(e)) return TEAM_TEXT.unknown
  if (!e.response) return TEAM_TEXT.network
  const apiMessage = String(
    (e.response.data as { message?: unknown } | undefined)?.message ?? '',
  )
  switch (e.response.status) {
    case 403:
      return TEAM_TEXT.forbidden
    case 404:
      return TEAM_TEXT.gone
    case 409:
      if (/owner/i.test(apiMessage)) return TEAM_TEXT.ownerCannotLeave
      return ctx === 'member'
        ? TEAM_TEXT.stale
        : TEAM_TEXT.businessStale
    case 429:
      return TEAM_TEXT.tooMany
    default:
      return TEAM_TEXT.unknown
  }
}

/** True when the failure means the list on screen is out of date (stale version or gone). */
export const isStale = (e: unknown): boolean =>
  axios.isAxiosError(e) &&
  (e.response?.status === 409 || e.response?.status === 404)

export async function fetchMembers(
  businessId: string,
): Promise<BusinessMember[]> {
  return (
    await api.get<{ items: BusinessMember[] }>(
      `/businesses/${businessId}/members`,
    )
  ).data.items
}

export async function createInvite(
  businessId: string,
  input: CreateInviteInput,
): Promise<InviteResponse['data']> {
  return (
    await api.post<InviteResponse>(`/businesses/${businessId}/invites`, input)
  ).data.data
}

export async function updateMember(
  businessId: string,
  membershipId: string,
  input: UpdateMemberInput,
): Promise<BusinessMember[]> {
  return (
    await api.patch<{ items: BusinessMember[] }>(
      `/businesses/${businessId}/members/${membershipId}`,
      input,
    )
  ).data.items
}

/** Removes a member; with your own membership id it is leaving the business. */
export async function removeMember(
  businessId: string,
  membershipId: string,
): Promise<void> {
  await api.delete(`/businesses/${businessId}/members/${membershipId}`)
}

export async function updateBusiness(
  businessId: string,
  input: { name?: string; nameAr?: string | null },
): Promise<BusinessDetail> {
  return (
    await api.patch<{ data: BusinessDetail }>(
      `/businesses/${businessId}`,
      input,
    )
  ).data.data
}

export type BusinessAction = 'hide' | 'unhide' | 'archive'

export async function runBusinessAction(
  businessId: string,
  action: BusinessAction,
  version: number,
): Promise<BusinessDetail> {
  return (
    await api.post<{ data: BusinessDetail }>(
      `/businesses/${businessId}/${action}`,
      { version },
    )
  ).data.data
}
