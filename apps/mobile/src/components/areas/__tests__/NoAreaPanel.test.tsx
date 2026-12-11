import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import type { ListedArea } from '@/lib/areas'
import { NoAreaPanel } from '../NoAreaPanel'

const FAQOUS = {
  id: 'a1',
  slug: 'faqous',
  nameAr: 'فاقوس',
  lat: 30.7283,
  lng: 31.797,
  radiusKm: 12,
  categories: [{ slug: 'pharmacy', count: 3 }],
} as ListedArea

describe('NoAreaPanel', () => {
  it('outside the area: title, nearest area, rows with distance', () => {
    const onSelect = jest.fn()
    renderUi(
      <NoAreaPanel
        start={{ kind: 'outside', nearest: FAQOUS, distanceKm: 40 }}
        areas={[FAQOUS]}
        location={{ lat: 30.0, lng: 31.2 }}
        onSelect={onSelect}
      />,
    )
    expect(screen.getByRole('header', { name: 'حواليك لسه مش في منطقتك' })).toBeTruthy()
    expect(screen.getByText(/أقرب منطقة ليك فاقوس/)).toBeTruthy()
    fireEvent.press(screen.getByText('فاقوس'))
    expect(onSelect).toHaveBeenCalledWith('faqous')
  })

  it('shows the empty state when no area is live', () => {
    renderUi(<NoAreaPanel start={{ kind: 'none' }} areas={[]} onSelect={jest.fn()} />)
    expect(screen.getByText('حواليك لسه مش متاح في أي منطقة.')).toBeTruthy()
  })
})
