import { StyleSheet } from 'react-native'
import { screen } from '@testing-library/react-native'
import type { PublicPlace } from '@hawaleak/types'
import { inLocale } from '@hawaleak/i18n/testing'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { HoursSection } from '@/components/places/HoursSection'
import { AboutSection } from '@/components/profile/AboutSection'
import { identityFor } from '@/components/profile/ProfileHeader'
import { cairoDay } from '@/lib/format'
import { dayHoursLabel } from '@/lib/hoursForm'

jest.mock('expo-secure-store', () => ({}))
jest.mock('@/lib/support', () => ({
  SUPPORT_WHATSAPP: '201555822172',
  PRIVACY_URL: 'https://hawaleak.com/ar/privacy',
  ABOUT_URL: 'https://hawaleak.com/ar/about',
}))

/** Review fixes on top of P3a-1…5: the account tab follows the language; closed days come from the data. */
describe('account tab in English', () => {
  it('sections read the active language', () => {
    renderUi(inLocale('en', <AboutSection />))
    expect(screen.getByText('About')).toBeTruthy()
    expect(screen.getByText('Privacy policy')).toBeTruthy()
  })

  it('the header identity is built in the given language', () => {
    expect(identityFor(null, 'en').title).toBe('Guest')
    expect(identityFor(null, 'ar').title).toBe('زائر')
  })
})

describe('place hours: closed days', () => {
  it('greys a day with no opening rows, whatever its label says', () => {
    const today = cairoDay(new Date()).weekday
    const tomorrow = (today + 1) % 7
    const place = {
      hours: [{ weekday: today, opensMin: 600, closesMin: 1200 }],
      openHours: null,
    } as unknown as PublicPlace
    renderUi(<HoursSection place={place} />)
    const closedLabel = screen.getByText(dayHoursLabel(place.hours, tomorrow))
    const openLabel = screen.getByText(dayHoursLabel(place.hours, today))
    const colorOf = (el: typeof closedLabel) => StyleSheet.flatten(el.props.style)?.color
    expect(colorOf(closedLabel)).not.toEqual(colorOf(openLabel))
  })
})
