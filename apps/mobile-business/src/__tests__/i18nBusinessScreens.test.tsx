import { render, screen } from '@testing-library/react-native'
import { assertParity, inLocale, sourcePluralProblems } from '@hawaleak/i18n/testing'
import type { BusinessBranch, BusinessMember, MyBusiness, OwnerPlace } from '@hawaleak/types'
import { StatusSheet } from '@/components/branch/StatusSheet'
import { MemberRow } from '@/components/team/MemberRow'
import * as branch from '@/i18n/branch'
import * as hours from '@/i18n/hours'
import * as profile from '@/i18n/profile'
import * as shop from '@/i18n/shop'
import * as team from '@/i18n/team'
import { dayHoursLabel, timeLabel } from '@/lib/hoursForm'
import { dayLabel, draftToException, emptyExceptionDraft, exceptionLabel } from '@/lib/ownerHours'
import { phoneProblem } from '@/lib/ownerPayload'
import { roleLabel } from '@/lib/roles'
import { needsFor, todayHours } from '@/lib/shopFront'
import { inviteMessage, memberBranchNames, teamErrorMessage } from '@/lib/team'
import { ThemeProvider } from '@/theme'

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}))

/** ADR-061 P3b-2: the Business screens' catalogues, and the libs and components in both languages. */
describe('P3b-2 catalogues', () => {
  it.each([
    ['branch', branch],
    ['hours', hours],
    ['profile', profile],
    ['shop', shop],
    ['team', team],
  ])('%s: English matches the Arabic source', (_name, cat) => {
    expect(() => assertParity(cat.ar, cat.en, 'en')).not.toThrow()
    expect(sourcePluralProblems(cat.ar)).toEqual([])
  })
})

describe('libs in Arabic and English', () => {
  it('times, weekdays and day labels', () => {
    expect(timeLabel(540, 'ar')).toBe('9:00 ص')
    expect(timeLabel(1290, 'en')).toBe('9:30 PM')
    expect(dayLabel('2026-12-17', 'ar')).toBe('الخميس 17/12')
    expect(dayLabel('2026-12-17', 'en')).toBe('Thursday 17/12')
    expect(dayHoursLabel([], 4, 'en')).toBe('Day off')
    expect(dayHoursLabel([{ weekday: 4, opensMin: 0, closesMin: 1440 }], 4, 'ar')).toBe('24 ساعة')
  })

  it('special days: errors and list rows', () => {
    const draft = { ...emptyExceptionDraft('2026-12-17'), closed: false, opens: 600, closes: 600 }
    expect(draftToException(draft, 'ar')).toBe('وقت الفتح والقفل مينفعش يبقوا نفس الوقت')
    expect(draftToException(draft, 'en')).toBe('Opening and closing times cannot be the same')
    const e = { startsOn: '2026-12-17', endsOn: '2026-12-19', closed: true, label: 'Eid' }
    expect(exceptionLabel(e, 'en')).toBe('Eid · Thursday 17/12 → Saturday 19/12 · Closed')
    expect(exceptionLabel(e, 'ar')).toBe('Eid · الخميس 17/12 ← السبت 19/12 · مقفول')
  })

  it('roles, branch names and invite message', () => {
    expect(roleLabel('VIEWER', 'ar')).toBe('مشاهدة فقط')
    expect(roleLabel('VIEWER', 'en')).toBe('View only')
    expect(memberBranchNames([], [], 'en')).toBe('All branches')
    const msg = inviteMessage({ businessName: 'Zed', role: 'EDITOR', code: 'AB12', locale: 'en' })
    expect(msg.split('\n')).toEqual([
      'You have been invited to join the «Zed» team on Hawaleak Business as Editor.',
      'Invite code: AB12',
      expect.stringContaining('Hawaleak Business'),
      'The code is valid for 7 days and can be used once.',
    ])
    expect(inviteMessage({ businessName: 'Zed', role: 'EDITOR', code: 'AB12', locale: 'ar' })).toContain(
      'بصلاحية محرّر',
    )
    expect(teamErrorMessage(new Error('x'), 'member', 'en')).toBe('Something went wrong. Try again.')
  })

  it('phone check and shop front', () => {
    expect(phoneProblem('12', 'en')).toBe('Invalid number. Write it like 01012345678')
    const place = { id: 'p', name: 'P', hours: [], isOpen24Hours: false, phone: null } as unknown as OwnerPlace
    expect(todayHours(place, new Date(), 'en')).toBe('No hours set')
    expect(todayHours(place, new Date(), 'ar')).toBe('مفيش مواعيد')
    const business = { status: 'ACTIVE', verification: 'VERIFIED', hiddenAt: null } as unknown as MyBusiness['business']
    const titles = needsFor(place, business, new Date(), 'en').map((n) => n.title)
    expect(titles).toEqual([
      'No photo of the shop',
      'No phone number',
      'Opening hours are missing',
      'Add a landmark near the shop',
    ])
  })

  it('photo counts use the language plural rules', () => {
    const ar = branch.getBranchText('ar').preview
    const en = branch.getBranchText('en').preview
    expect([1, 2, 3, 11].map((count) => ar.photoCount({ count }))).toEqual([
      'صورة واحدة',
      'صورتين',
      '3 صور',
      '11 صورة',
    ])
    expect([1, 3].map((count) => en.photoCount({ count }))).toEqual(['1 photo', '3 photos'])
  })
})

describe('components follow the active language', () => {
  const wrap = (locale: 'ar' | 'en', ui: React.ReactElement) => inLocale(locale, <ThemeProvider>{ui}</ThemeProvider>)
  const member = { id: 'm', phone: '010***678', role: 'STAFF', placeIds: [], isMe: true } as unknown as BusinessMember
  const branches: BusinessBranch[] = []

  it('member row', () => {
    render(wrap('en', <MemberRow member={member} branches={branches} />))
    expect(screen.getByText('Staff')).toBeTruthy()
    expect(screen.getByText('You')).toBeTruthy()
    expect(screen.getByText('All branches')).toBeTruthy()
  })

  it('status sheet presets', () => {
    const props = { visible: true, isOpen: true, saving: false, error: null, onClose: jest.fn(), onPick: jest.fn() }
    const { unmount } = render(wrap('en', <StatusSheet {...props} />))
    expect(screen.getByText('Closed until when?')).toBeTruthy()
    expect(screen.getByText('Until end of day')).toBeTruthy()
    unmount()
    render(wrap('ar', <StatusSheet {...props} />))
    expect(screen.getByText('مقفول لحد إمتى؟')).toBeTruthy()
    expect(screen.getByText('لحد آخر النهارده')).toBeTruthy()
  })
})
