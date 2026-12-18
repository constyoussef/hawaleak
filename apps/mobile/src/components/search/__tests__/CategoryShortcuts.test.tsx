import type { Category } from '@hawaleak/types'
import { inLocale } from '@hawaleak/i18n/testing'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { CategoryShortcuts } from '../CategoryShortcuts'

jest.mock('@/components/worlds/useWorldTint', () => ({
  useWorldTint: () => ({ soft: '#eee', fg: '#000' }),
}))

const base = {
  nameAr: 'صيدلية',
  nameEn: 'Pharmacy',
  icon: 'medkit-outline',
  colorKey: 'teal',
  supportsDoctors: false,
  keywords: [],
} as unknown as Category

const categories: Category[] = [
  { ...base, id: '1', slug: 'pharmacy', pluralAr: 'صيدليات', pluralEn: 'Pharmacies', sort: 1 },
  { ...base, id: '2', slug: 'cafe', pluralAr: 'كافيهات', pluralEn: '', sort: 2 },
]

describe('CategoryShortcuts', () => {
  it('English shows the English plural, falling back to Arabic when it is empty', () => {
    const { getByText, queryByText } = renderUi(
      inLocale('en', <CategoryShortcuts categories={categories} onPress={jest.fn()} />),
    )
    expect(getByText('Pharmacies')).toBeTruthy()
    expect(queryByText('صيدليات')).toBeNull()
    expect(getByText('كافيهات')).toBeTruthy()
  })

  it('Arabic keeps the Arabic plural', () => {
    const { getByText, queryByText } = renderUi(
      inLocale('ar', <CategoryShortcuts categories={categories} onPress={jest.fn()} />),
    )
    expect(getByText('صيدليات')).toBeTruthy()
    expect(queryByText('Pharmacies')).toBeNull()
  })
})
