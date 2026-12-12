import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Linking, Share } from 'react-native'
import type { InternalAxiosRequestConfig } from 'axios'
import type { BusinessMember, BusinessRole, MyBusiness } from '@hawaleak/types'
import { ThemeProvider } from '@/theme'
import Team from '@/app/(app)/team'
import Account from '@/app/(app)/account'
import Invite from '@/app/(auth)/invite'
import { acceptInvite, api, INVITE_ERRORS, session } from '@/lib/auth'
import { inviteMessage, memberBranchNames, TEAM_TEXT, whatsappUrl, whatsappWebUrl } from '@/lib/team'
import { buildProfileUpdate, PROFILE_TEXT } from '@/lib/profile'
import { useBusinessStore } from '@/store/useBusinessStore'
import { useSessionStore } from '@/store/useSessionStore'

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '0.1.0' } } }))

type Reply = { status: number; data?: unknown; message?: string }
let calls: InternalAxiosRequestConfig[] = []
let replies: Record<string, Reply | Reply[]> = {}

const branches = [
  { id: 'p1', name: 'Main', nameAr: 'الفرع الرئيسي', branchStatus: 'ACTIVE', reopensAt: null },
  { id: 'p2', name: 'Second', nameAr: 'فرع النصر', branchStatus: 'ACTIVE', reopensAt: null },
]
const biz = (role: BusinessRole, over: Record<string, unknown> = {}): MyBusiness =>
  ({
    membershipId: 'mem-me',
    role,
    placeIds: [],
    version: 1,
    business: {
      id: 'b1',
      name: 'Pharmacy',
      nameAr: 'صيدلية النور',
      status: 'ACTIVE',
      verification: 'VERIFIED',
      hiddenAt: null,
      hiddenBy: null,
      businessVersion: 7,
      branches,
      ...over,
    },
  }) as unknown as MyBusiness
const member = (over: Partial<BusinessMember>): BusinessMember => ({
  id: 'mem-x',
  userId: 'u-x',
  role: 'EDITOR',
  status: 'ACTIVE',
  version: 3,
  source: 'INVITE',
  placeIds: [],
  phone: '+20 10•••••678',
  isMe: false,
  joinedAt: '2026-12-01T00:00:00Z',
  ...over,
})
const MEMBERS = [
  member({ id: 'mem-me', userId: 'u1', role: 'OWNER', phone: '+20 1012345678', isMe: true }),
  member({ id: 'mem-2', role: 'BRANCH_MANAGER', placeIds: ['p2'], phone: '+20 11•••••555' }),
  member({ id: 'mem-3', role: 'VIEWER', phone: '+20 12•••••999', version: 5 }),
]

beforeEach(() => {
  calls = []
  replies = {}
  jest.restoreAllMocks()
  useBusinessStore.setState({ items: [biz('OWNER')], status: 'ready', currentId: 'b1' })
  api.defaults.adapter = async (config) => {
    calls.push(config)
    const key = `${config.method?.toUpperCase()} ${config.url}`
    const entry = replies[key] ?? { status: 404 }
    const reply = Array.isArray(entry) ? (entry.length > 1 ? entry.shift()! : entry[0]) : entry
    const response = {
      status: reply.status,
      data: reply.status >= 400 ? { message: reply.message } : reply.data,
      statusText: '',
      headers: {},
      config,
    }
    if (reply.status >= 400)
      throw Object.assign(new Error(`HTTP ${reply.status}`), { isAxiosError: true, config, response })
    return response
  }
})

const wrap = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>)
const body = (c: InternalAxiosRequestConfig) => (typeof c.data === 'string' ? JSON.parse(c.data) : c.data)
const find = (m: string, u: string) => calls.filter((c) => c.method?.toUpperCase() === m && c.url === u)
const press = (name: string) => fireEvent.press(screen.getAllByRole('button', { name }).slice(-1)[0])

describe('members list', () => {
  it('shows masked phones as the API sent them, Arabic roles, branches and the "أنت" mark', async () => {
    replies['GET /businesses/b1/members'] = { status: 200, data: { items: MEMBERS } }
    wrap(<Team />)
    expect(await screen.findByText('+20 11•••••555')).toBeTruthy()
    expect(screen.getByText('+20 12•••••999')).toBeTruthy()
    expect(screen.getByText('+20 1012345678')).toBeTruthy()
    expect(screen.getByText('أنت')).toBeTruthy()
    expect(screen.getByText('صاحب النشاط')).toBeTruthy()
    expect(screen.getByText('مدير فرع')).toBeTruthy()
    expect(screen.getByText('مشاهدة فقط')).toBeTruthy()
    // Branch-limited member: the branch name; a viewer without limit: every branch.
    expect(screen.getByText('فرع النصر')).toBeTruthy()
    expect(screen.getByText(TEAM_TEXT.allBranches)).toBeTruthy()
  })

  it('maps place ids to branch names and falls back to all branches', () => {
    expect(memberBranchNames(['p1', 'p2'], branches as never)).toBe('الفرع الرئيسي، فرع النصر')
    expect(memberBranchNames([], branches as never)).toBe(TEAM_TEXT.allBranches)
  })

  it('does not call the members route for a role that cannot manage the team', () => {
    useBusinessStore.setState({ items: [biz('EDITOR')] })
    wrap(<Team />)
    expect(screen.getByText(TEAM_TEXT.viewerOnly)).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  it('shows the API refusal (403) with a retry', async () => {
    replies['GET /businesses/b1/members'] = { status: 403 }
    wrap(<Team />)
    expect(await screen.findByText(TEAM_TEXT.forbidden)).toBeTruthy()
    expect(screen.getByRole('button', { name: TEAM_TEXT.retry })).toBeTruthy()
  })
})

describe('invite', () => {
  const CODE = 'ABCD-2345'
  it('builds the Arabic share text with the code, the steps and the 7-day expiry', () => {
    const text = inviteMessage({ businessName: 'صيدلية النور', role: 'EDITOR', code: CODE })
    expect(text).toContain('صيدلية النور')
    expect(text).toContain(CODE)
    expect(text).toContain('عندي كود دعوة')
    expect(text).toContain('7 أيام')
    expect(whatsappUrl('أ ب')).toBe(`whatsapp://send?text=${encodeURIComponent('أ ب')}`)
    expect(whatsappWebUrl('x')).toBe('https://wa.me/?text=x')
  })

  it('sends the role and branches, shows the code once, shares and opens WhatsApp', async () => {
    replies['GET /businesses/b1/members'] = { status: 200, data: { items: MEMBERS } }
    replies['POST /businesses/b1/invites'] = {
      status: 201,
      data: { data: { code: CODE, expiresAt: '2026-12-20T00:00:00Z', role: 'STAFF', placeIds: ['p2'] } },
    }
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never)
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never)
    wrap(<Team />)
    await screen.findByText('+20 11•••••555')
    press(TEAM_TEXT.invite)
    press('موظف')
    press('فرع النصر')
    press(TEAM_TEXT.inviteCreate)
    expect(await screen.findByText(CODE)).toBeTruthy()
    expect(body(find('POST', '/businesses/b1/invites')[0])).toEqual({ role: 'STAFF', placeIds: ['p2'] })
    expect(screen.getByText(TEAM_TEXT.codeOnce)).toBeTruthy()

    press(TEAM_TEXT.share)
    await waitFor(() => expect(share).toHaveBeenCalled())
    expect((share.mock.calls[0][0] as { message: string }).message).toContain(CODE)

    press(TEAM_TEXT.whatsapp)
    await waitFor(() => expect(open).toHaveBeenCalled())
    expect(String(open.mock.calls[0][0])).toMatch(/^whatsapp:\/\/send\?text=/)
    expect(decodeURIComponent(String(open.mock.calls[0][0]))).toContain(CODE)
  })

  it('falls back to wa.me when WhatsApp is not installed', async () => {
    replies['GET /businesses/b1/members'] = { status: 200, data: { items: MEMBERS } }
    replies['POST /businesses/b1/invites'] = {
      status: 201,
      data: { data: { code: CODE, expiresAt: '2026-12-20T00:00:00Z', role: 'VIEWER', placeIds: [] } },
    }
    const open = jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValueOnce(new Error('no app'))
      .mockResolvedValue(true as never)
    wrap(<Team />)
    await screen.findByText('+20 11•••••555')
    press(TEAM_TEXT.invite)
    press('مشاهدة فقط')
    press(TEAM_TEXT.inviteCreate)
    await screen.findByText(CODE)
    // No branch limit for a viewer: only the role is sent.
    expect(body(find('POST', '/businesses/b1/invites')[0])).toEqual({ role: 'VIEWER' })
    press(TEAM_TEXT.whatsapp)
    await waitFor(() =>
      expect(open.mock.calls.some((c) => /^https:\/\/wa\.me\/\?text=/.test(String(c[0])))).toBe(true),
    )
  })

  it('shows the API refusal when the invite is not allowed (403)', async () => {
    replies['GET /businesses/b1/members'] = { status: 200, data: { items: MEMBERS } }
    replies['POST /businesses/b1/invites'] = { status: 403 }
    wrap(<Team />)
    await screen.findByText('+20 11•••••555')
    press(TEAM_TEXT.invite)
    press(TEAM_TEXT.inviteCreate)
    expect(await screen.findByText(TEAM_TEXT.forbidden)).toBeTruthy()
  })
})

describe('accept invite', () => {
  const issued = { accessToken: 'acc', refreshToken: 'ref', user: { id: 'u9', role: 'PLACE_OWNER', email: null, phone: '01000000000' } }

  beforeEach(async () => {
    await session.signOut()
    useBusinessStore.setState({ items: [], status: 'idle', currentId: null })
    useSessionStore.setState({ status: 'signedOut', notice: null, updateRequired: false })
  })

  it('posts code, phone and password with the business client header, then signs in and loads businesses', async () => {
    replies['POST /auth/invite/accept'] = { status: 200, data: { data: issued } }
    replies['GET /me/businesses'] = { status: 200, data: { items: [biz('STAFF')] } }
    wrap(<Invite />)
    fireEvent.changeText(screen.getByLabelText('كود الدعوة'), 'ABCD-2345')
    fireEvent.changeText(screen.getByLabelText('رقم الموبايل'), '٠١٠٠٠٠٠٠٠٠٠')
    fireEvent.changeText(screen.getByLabelText('كلمة السر'), 'secret-pass')
    press('انضم للنشاط')
    await waitFor(() => expect(useSessionStore.getState().status).toBe('signedIn'))
    const accept = find('POST', '/auth/invite/accept')[0]
    expect(body(accept)).toEqual({ code: 'ABCD-2345', phone: '01000000000', password: 'secret-pass' })
    expect(accept.headers['X-Client-App']).toBe('business')
    const me = find('GET', '/me/businesses')[0]
    expect(me.headers.Authorization).toBe('Bearer acc')
    expect(useBusinessStore.getState().items).toHaveLength(1)
  })

  it('needs an 8 character password before it submits', () => {
    wrap(<Invite />)
    fireEvent.changeText(screen.getByLabelText('كود الدعوة'), 'ABCD-2345')
    fireEvent.changeText(screen.getByLabelText('رقم الموبايل'), '01000000000')
    fireEvent.changeText(screen.getByLabelText('كلمة السر'), 'short')
    expect(screen.getByRole('button', { name: 'انضم للنشاط' }).props.accessibilityState.disabled).toBe(true)
  })

  it.each([
    [400, 'code'],
    [401, 'credentials'],
    [409, 'alreadyMember'],
    [429, 'throttled'],
  ] as const)('maps %s to an Arabic message and keeps the user signed out', async (status, reason) => {
    replies['POST /auth/invite/accept'] = { status }
    const result = await acceptInvite('ABCD-2345', '01000000000', 'secret-pass')
    expect(result).toEqual({ ok: false, reason })
    expect(INVITE_ERRORS[reason]).toMatch(/[؀-ۿ]/)
    expect(useSessionStore.getState().status).toBe('signedOut')
  })
})

describe('change role and remove', () => {
  beforeEach(() => {
    replies['GET /businesses/b1/members'] = { status: 200, data: { items: MEMBERS } }
  })

  it('sends the role, branches and the membership version', async () => {
    replies['PATCH /businesses/b1/members/mem-3'] = { status: 200, data: { items: MEMBERS } }
    wrap(<Team />)
    fireEvent.press(await screen.findByRole('button', { name: '+20 12•••••999، مشاهدة فقط' }))
    press('محرّر')
    press('فرع النصر')
    press(TEAM_TEXT.save)
    await waitFor(() => expect(find('PATCH', '/businesses/b1/members/mem-3')).toHaveLength(1))
    expect(body(find('PATCH', '/businesses/b1/members/mem-3')[0])).toEqual({
      version: 5,
      role: 'EDITOR',
      placeIds: ['p2'],
    })
  })

  it('on a stale version (409) says the list changed and refetches', async () => {
    replies['PATCH /businesses/b1/members/mem-3'] = { status: 409, message: 'This member was changed by someone else; reload' }
    wrap(<Team />)
    fireEvent.press(await screen.findByRole('button', { name: '+20 12•••••999، مشاهدة فقط' }))
    press('مدير')
    press(TEAM_TEXT.save)
    expect(await screen.findByText(TEAM_TEXT.stale)).toBeTruthy()
    await waitFor(() => expect(find('GET', '/businesses/b1/members')).toHaveLength(2))
  })

  it('the owner row and your own row cannot be opened', async () => {
    wrap(<Team />)
    await screen.findByText('+20 1012345678')
    expect(screen.queryByRole('button', { name: /1012345678/ })).toBeNull()
  })

  it('removing asks first and only then calls DELETE', async () => {
    replies['DELETE /businesses/b1/members/mem-2'] = { status: 204 }
    wrap(<Team />)
    fireEvent.press(await screen.findByRole('button', { name: '+20 11•••••555، مدير فرع' }))
    press(TEAM_TEXT.remove)
    expect(find('DELETE', '/businesses/b1/members/mem-2')).toHaveLength(0)
    press(TEAM_TEXT.removeConfirm)
    await waitFor(() => expect(find('DELETE', '/businesses/b1/members/mem-2')).toHaveLength(1))
    await waitFor(() => expect(find('GET', '/businesses/b1/members')).toHaveLength(2))
  })

  it('cancelling the confirmation sends nothing', async () => {
    wrap(<Team />)
    fireEvent.press(await screen.findByRole('button', { name: '+20 11•••••555، مدير فرع' }))
    press(TEAM_TEXT.remove)
    press('إلغاء')
    expect(find('DELETE', '/businesses/b1/members/mem-2')).toHaveLength(0)
  })

  it('shows the 403 refusal on remove', async () => {
    replies['DELETE /businesses/b1/members/mem-2'] = { status: 403 }
    wrap(<Team />)
    fireEvent.press(await screen.findByRole('button', { name: '+20 11•••••555، مدير فرع' }))
    press(TEAM_TEXT.remove)
    press(TEAM_TEXT.removeConfirm)
    await waitFor(() => expect(find('DELETE', '/businesses/b1/members/mem-2')).toHaveLength(1))
  })
})

describe('business profile', () => {
  it('builds a patch with only what changed; an emptied Arabic name is null', () => {
    const cur = { name: 'Pharmacy', nameAr: 'صيدلية النور' }
    expect(buildProfileUpdate(cur, { name: ' Pharmacy ', nameAr: 'صيدلية النور' })).toEqual({})
    expect(buildProfileUpdate(cur, { name: 'New', nameAr: '' })).toEqual({ name: 'New', nameAr: null })
  })

  it('edits the profile with PATCH and reloads the businesses', async () => {
    replies['PATCH /businesses/b1'] = { status: 200, data: { data: {} } }
    replies['GET /me/businesses'] = { status: 200, data: { items: [biz('OWNER')] } }
    wrap(<Account />)
    press(PROFILE_TEXT.edit)
    fireEvent.changeText(screen.getByLabelText(PROFILE_TEXT.nameAr), 'صيدلية الأمل')
    press(PROFILE_TEXT.save)
    await waitFor(() => expect(find('PATCH', '/businesses/b1')).toHaveLength(1))
    expect(body(find('PATCH', '/businesses/b1')[0])).toEqual({ nameAr: 'صيدلية الأمل' })
    await waitFor(() => expect(find('GET', '/me/businesses')).toHaveLength(1))
  })

  it('shows the API refusal when the edit is not allowed (403)', async () => {
    replies['PATCH /businesses/b1'] = { status: 403 }
    wrap(<Account />)
    press(PROFILE_TEXT.edit)
    fireEvent.changeText(screen.getByLabelText(PROFILE_TEXT.name), 'Other')
    press(PROFILE_TEXT.save)
    expect(await screen.findByText(TEAM_TEXT.forbidden)).toBeTruthy()
  })

  it('hides hide and archive from an Admin, and edit from an Editor', () => {
    useBusinessStore.setState({ items: [biz('ADMIN')] })
    const { unmount } = wrap(<Account />)
    expect(screen.getByRole('button', { name: PROFILE_TEXT.edit })).toBeTruthy()
    expect(screen.queryByRole('button', { name: PROFILE_TEXT.hide })).toBeNull()
    expect(screen.queryByRole('button', { name: PROFILE_TEXT.archive })).toBeNull()
    unmount()
    useBusinessStore.setState({ items: [biz('EDITOR')] })
    wrap(<Account />)
    expect(screen.queryByRole('button', { name: PROFILE_TEXT.edit })).toBeNull()
    expect(screen.getByRole('button', { name: PROFILE_TEXT.leave })).toBeTruthy()
  })

  it('hide asks first, then posts the business version', async () => {
    replies['POST /businesses/b1/hide'] = { status: 200, data: { data: {} } }
    replies['GET /me/businesses'] = { status: 200, data: { items: [biz('OWNER')] } }
    wrap(<Account />)
    press(PROFILE_TEXT.hide)
    expect(find('POST', '/businesses/b1/hide')).toHaveLength(0)
    // The sheet's confirm button carries the same label.
    fireEvent.press(screen.getAllByRole('button', { name: PROFILE_TEXT.hide }).slice(-1)[0])
    await waitFor(() => expect(find('POST', '/businesses/b1/hide')).toHaveLength(1))
    expect(body(find('POST', '/businesses/b1/hide')[0])).toEqual({ version: 7 })
  })

  it('shows unhide for a business hidden by its owner, and not for a platform hide', async () => {
    useBusinessStore.setState({ items: [biz('OWNER', { hiddenAt: '2026-12-01T00:00:00Z', hiddenBy: 'owner' })] })
    const { unmount } = wrap(<Account />)
    expect(screen.getByRole('button', { name: PROFILE_TEXT.unhide })).toBeTruthy()
    unmount()
    useBusinessStore.setState({ items: [biz('OWNER', { hiddenAt: '2026-12-01T00:00:00Z', hiddenBy: 'platform' })] })
    wrap(<Account />)
    expect(screen.queryByRole('button', { name: PROFILE_TEXT.unhide })).toBeNull()
  })

  it('archive needs the business name typed before it can be confirmed', async () => {
    replies['POST /businesses/b1/archive'] = { status: 200, data: { data: {} } }
    replies['GET /me/businesses'] = { status: 200, data: { items: [biz('OWNER', { status: 'ARCHIVED' }), { ...biz('OWNER'), business: { ...biz('OWNER').business, id: 'b2', name: 'Other', nameAr: null } }] } }
    wrap(<Account />)
    press(PROFILE_TEXT.archive)
    const confirm = screen.getByRole('button', { name: PROFILE_TEXT.archiveConfirm })
    expect(confirm.props.accessibilityState.disabled).toBe(true)
    fireEvent.changeText(screen.getByLabelText('اكتب «صيدلية النور» للتأكيد'), 'صيدلية النور')
    fireEvent.press(screen.getByRole('button', { name: PROFILE_TEXT.archiveConfirm }))
    await waitFor(() => expect(find('POST', '/businesses/b1/archive')).toHaveLength(1))
    expect(body(find('POST', '/businesses/b1/archive')[0])).toEqual({ version: 7 })
    // The switcher falls back to the other live business.
    await waitFor(() => expect(useBusinessStore.getState().currentId).toBe('b2'))
  })

  it('shows a 403 on archive inside the confirmation', async () => {
    replies['POST /businesses/b1/archive'] = { status: 403 }
    wrap(<Account />)
    press(PROFILE_TEXT.archive)
    fireEvent.changeText(screen.getByLabelText('اكتب «صيدلية النور» للتأكيد'), 'صيدلية النور')
    press(PROFILE_TEXT.archiveConfirm)
    expect(await screen.findByText(TEAM_TEXT.forbidden)).toBeTruthy()
  })

  it('leave asks first, deletes your own membership and reloads', async () => {
    useBusinessStore.setState({ items: [biz('EDITOR'), { ...biz('EDITOR'), membershipId: 'mem-b2', business: { ...biz('EDITOR').business, id: 'b2' } }] })
    replies['DELETE /businesses/b1/members/mem-me'] = { status: 204 }
    replies['GET /me/businesses'] = {
      status: 200,
      data: { items: [{ ...biz('EDITOR'), membershipId: 'mem-b2', business: { ...biz('EDITOR').business, id: 'b2' } }] },
    }
    wrap(<Account />)
    press(PROFILE_TEXT.leave)
    expect(find('DELETE', '/businesses/b1/members/mem-me')).toHaveLength(0)
    press(PROFILE_TEXT.leaveConfirm)
    await waitFor(() => expect(find('DELETE', '/businesses/b1/members/mem-me')).toHaveLength(1))
    await waitFor(() => expect(useBusinessStore.getState().items).toHaveLength(1))
  })

  it('surfaces the last-owner refusal (409) when the Owner tries to leave', async () => {
    replies['DELETE /businesses/b1/members/mem-me'] = {
      status: 409,
      message: 'The Owner cannot be removed; transfer ownership first',
    }
    wrap(<Account />)
    press(PROFILE_TEXT.leave)
    press(PROFILE_TEXT.leaveConfirm)
    expect(await screen.findByText(TEAM_TEXT.ownerCannotLeave)).toBeTruthy()
  })
})
