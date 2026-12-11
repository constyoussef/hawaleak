import { screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { AboutSection } from '../AboutSection'

jest.mock('@/lib/support', () => ({
  SUPPORT_WHATSAPP: '',
  PRIVACY_URL: 'https://hawaleak.com/ar/privacy',
  ABOUT_URL: 'https://hawaleak.com/ar/about',
}))

it('hides the WhatsApp row when the number is empty', () => {
  renderUi(<AboutSection />)
  expect(screen.getByText('سياسة الخصوصية')).toBeTruthy()
  expect(screen.queryByText('تواصل معنا على واتساب')).toBeNull()
})
