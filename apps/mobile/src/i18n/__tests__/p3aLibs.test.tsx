import { screen } from '@testing-library/react-native'
import type { PublicPlace } from '@hawaleak/types'
import { assertParity, inLocale, sourcePluralProblems } from '@hawaleak/i18n/testing'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { HoursEditor } from '@/components/staff/HoursEditor'
import { useLanguageStore } from '@/store/useLanguageStore'
import { ar as formatAr, en as formatEn } from '../formatText'
import { ar as errorAr, en as errorEn } from '../errorText'
import { ar as claimAr, en as claimEn } from '../claimText'
import { ar as doctorAr, en as doctorEn } from '../doctorText'
import { ar as staffAr, en as staffEn } from '../staff'
import { accessRows } from '@/lib/accessInfo'
import { buildingTitle } from '@/lib/buildingLink'
import { versionLabel } from '@/lib/buildInfo'
import { feeLabel, specialtyLabel, todayLine } from '@/lib/doctors'
import { openStatusLabel, relativeUpdateLabel, statusHeadline } from '@/lib/format'
import { dayHoursLabel, timeLabel, WEEK } from '@/lib/hoursForm'
import { CLAIM_STATE, claimError } from '@/lib/ownerClaims'
import { untilPresets } from '@/lib/ownerStatus'
import { doctorsCount, placesCount } from '@/lib/plurals'
import { saveErrorMessage } from '@/lib/saveError'

jest.mock('expo-secure-store', () => ({}))

describe('P3a lib catalogues parity', () => {
  it.each([
    ['formatText', formatAr, formatEn],
    ['errorText', errorAr, errorEn],
    ['claimText', claimAr, claimEn],
    ['doctorText', doctorAr, doctorEn],
    ['staff', staffAr, staffEn],
  ] as const)('%s: English matches Arabic keys and placeholders', (_name, ar, en) => {
    assertParity(ar, en, 'en')
    expect(sourcePluralProblems(ar)).toEqual([])
  })
})

describe('helpers in English', () => {
  const NOW = new Date('2026-12-16T10:00:00Z') // 12:00 in Cairo, a Wednesday

  it('times, hours and counts', () => {
    expect(timeLabel(540, 'en')).toBe('9:00 AM')
    expect(timeLabel(1290, 'en')).toBe('9:30 PM')
    const rows = [{ weekday: 3, opensMin: 540, closesMin: 1020 }] as Parameters<typeof dayHoursLabel>[0]
    expect(dayHoursLabel(rows, 3, 'en')).toBe('9:00 AM – 5:00 PM')
    expect(dayHoursLabel(rows, 4, 'en')).toBe('Day off')
    expect(placesCount(1, 'en')).toBe('1 place')
    expect(placesCount(3, 'en')).toBe('3 places')
    expect(doctorsCount(12, 'en')).toBe('12 doctors')
  })

  it('open status and its headline', () => {
    const closes = { openNow: true, closesAt: '2026-12-16T19:00:00Z', opensAt: null }
    expect(openStatusLabel(closes as never, NOW, 'en').text).toBe('Open · Closes 9:00 PM')
    expect(statusHeadline(closes as never, NOW, 'en')).toEqual({
      headline: 'Open now',
      caption: 'Closes 9:00 PM',
      tone: 'open',
    })
    const allDay = { openNow: true, closesAt: null, opensAt: null }
    expect(statusHeadline(allDay as never, NOW, 'en').caption).toBe('24 hours')
    expect(statusHeadline(null, NOW, 'en').headline).toBe('Hours not available')
    expect(relativeUpdateLabel('2026-12-13T10:00:00Z', NOW, 'en')).toBe('3 days ago')
  })

  it('doctors, access rows, build info', () => {
    expect(specialtyLabel('PEDIATRICS' as never, 'en')).toBe('Pediatrics')
    expect(feeLabel(200, 'en')).toBe('Visit EGP 200')
    expect(todayLine({ status: null, today: [], hours: [] } as never, NOW, 'en').text).toBe(
      'Schedule not recorded',
    )
    const place = {
      floor: { level: 2, label: '', labelAr: '' },
      unit: { kind: 'APARTMENT', label: '5' },
    } as unknown as PublicPlace
    expect(accessRows(place, 'en')).toEqual([
      expect.objectContaining({ key: 'floor', label: 'Floor and unit', text: 'Floor 2, Apartment 5' }),
    ])
    expect(buildingTitle({ nameAr: null, name: null, buildingNumber: '12', streetAr: null, street: null }, 'en')).toBe(
      'Building 12',
    )
    expect(versionLabel('1.0.0', 9, 'en')).toContain('Version')
  })

  it('errors and owner wording', () => {
    expect(saveErrorMessage({ response: { status: 403 } }, {}, 'en')).toBe('Your account isn’t allowed to do this.')
    expect(claimError({ response: { status: 401, data: {} } }, 'en')).toBe('Your session ended. Sign in again.')
    expect(untilPresets('en').map((p) => p.label)).toEqual(['1 hour', '3 hours', 'Until end of day'])
  })
})

describe('helpers in Arabic keep their wording', () => {
  it('Arabic counts and hours', () => {
    expect(placesCount(1, 'ar')).toBe('مكان واحد')
    expect(placesCount(2, 'ar')).toBe('مكانين')
    expect(placesCount(3, 'ar')).toBe('3 أماكن')
    expect(placesCount(11, 'ar')).toBe('11 مكان')
    expect(placesCount(100, 'ar')).toBe('100 مكان')
    expect(timeLabel(540, 'ar')).toBe('9:00 ص')
  })
})

describe('labels read the saved language on access', () => {
  afterEach(() => useLanguageStore.setState({ language: 'ar' }))

  it('week days, claim states', () => {
    expect(WEEK[0].label).toBe('السبت')
    useLanguageStore.setState({ language: 'en' })
    expect(WEEK[0].label).toBe('Saturday')
    expect(CLAIM_STATE.APPROVED.label).toBe('Approved')
  })
})

describe('staff hours editor in English', () => {
  it('shows English modes and day names', () => {
    useLanguageStore.setState({ language: 'en' })
    renderUi(inLocale('en', <HoursEditor value={{ mode: 'perDay', days: {} }} onChange={() => undefined} />))
    expect(screen.getByText('By day')).toBeTruthy()
    expect(screen.getByText('Saturday')).toBeTruthy()
    useLanguageStore.setState({ language: 'ar' })
  })
})
