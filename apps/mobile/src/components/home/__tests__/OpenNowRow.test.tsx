import { inLocale } from '@hawaleak/i18n/testing'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { OpenNowRow } from '../OpenNowRow'

jest.mock('@/components/worlds/shared/PlaceRow', () => {
  const { Text } = require('react-native')
  return { PlaceRow: ({ extra }: { extra?: string | null }) => <Text testID="extra">{extra}</Text> }
})
jest.mock('@/components/worlds/useWorldTint', () => ({ useWorldTint: () => ({}) }))
jest.mock('@/components/ui', () => ({ CategoryIcon: () => null }))
jest.mock('@/hooks/useCategories', () => ({ useCategories: () => [] }))
jest.mock('@/lib/format', () => ({
  ...jest.requireActual('@/lib/format'),
  keyAttribute: () => null,
}))

const place = (nameEn: string) =>
  ({
    id: 'p1',
    category: {
      id: 'c1',
      slug: 'pharmacy',
      nameAr: 'صيدلية',
      nameEn,
      pluralAr: 'صيدليات',
      pluralEn: 'Pharmacies',
      icon: 'medkit-outline',
      colorKey: 'teal',
      supportsDoctors: false,
    },
  }) as never

describe('OpenNowRow', () => {
  it('English second line uses the English category name', () => {
    const { getByTestId } = renderUi(inLocale('en', <OpenNowRow place={place('Pharmacy')} />))
    expect(getByTestId('extra').props.children).toBe('Pharmacy')
  })

  it('English falls back to Arabic when the English name is empty', () => {
    const { getByTestId } = renderUi(inLocale('en', <OpenNowRow place={place('')} />))
    expect(getByTestId('extra').props.children).toBe('صيدلية')
  })

  it('Arabic keeps the Arabic name', () => {
    const { getByTestId } = renderUi(inLocale('ar', <OpenNowRow place={place('Pharmacy')} />))
    expect(getByTestId('extra').props.children).toBe('صيدلية')
  })
})
