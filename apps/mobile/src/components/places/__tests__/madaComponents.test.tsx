import { fireEvent, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import type { Category } from '@hawaleak/types'
import { ContextBand, StatusPill } from '@/components/ui'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { CategoryTiles } from '../CategoryTiles'
import { PlaceCover } from '../PlaceCover'

jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: { medkit: 1 } }),
}))

const cat = (slug: string, pluralAr: string, supportsDoctors = false) =>
  ({ id: slug, slug, pluralAr, icon: 'medkit', colorKey: 'teal', supportsDoctors }) as unknown as Category

describe('ContextBand', () => {
  it('is one button with title, count and caption', () => {
    const onPress = jest.fn()
    renderUi(
      <ContextBand
        icon="moon"
        kicker="بالليل"
        title="صيدليات فاتحة"
        count="12"
        countUnit="صيدلية"
        caption="الأقرب 300 م"
        onPress={onPress}
      />,
    )
    const button = screen.getByRole('button', {
      name: 'صيدليات فاتحة. 12 صيدلية. الأقرب 300 م',
    })
    expect(screen.getByText('بالليل')).toBeTruthy()
    expect(screen.getByText('الأقرب 300 م')).toBeTruthy()
    expect(screen.getByLabelText('12 صيدلية')).toBeTruthy()
    fireEvent.press(button)
    expect(onPress).toHaveBeenCalledTimes(1)
  })
})

describe('PlaceCover', () => {
  it('without a photo: typographic cover at height 232 with the category word', () => {
    renderUi(<PlaceCover colorKey="teal" icon="medkit" categoryWord="صيدلية" />)
    const style = StyleSheet.flatten(screen.getByTestId('place-cover-typographic').props.style)
    expect(style.height).toBe(232)
    expect(screen.queryByTestId('place-cover-photo')).toBeNull()
    expect(screen.getByText('صيدلية', { includeHiddenElements: true })).toBeTruthy()
  })

  it('the cover word is cropped by the cover edge, never ellipsized', () => {
    renderUi(<PlaceCover colorKey="teal" icon="medkit" categoryWord="صيدلية" />)
    const word = screen.getByText('صيدلية', { includeHiddenElements: true })
    expect(word.props.numberOfLines).toBeUndefined()
    expect(word.props.ellipsizeMode).toBeUndefined()
    const wrap = StyleSheet.flatten(screen.getByTestId('place-cover-word-wrap', { includeHiddenElements: true }).props.style)
    expect(wrap.width).toBeGreaterThan(1000)
    expect(wrap.flexDirection).toBe('row')
    expect(StyleSheet.flatten(screen.getByTestId('place-cover-typographic').props.style).overflow).toBe('hidden')
  })

  it('with a photo: 4:3 photo cover, overlay children stay reachable', () => {
    renderUi(
      <PlaceCover imageUrl="https://example.com/a.jpg" categoryWord="صيدلية">
        <ContextBand icon="moon" title="overlay" onPress={() => {}} />
      </PlaceCover>,
    )
    const style = StyleSheet.flatten(screen.getByTestId('place-cover-photo').props.style)
    expect(style.aspectRatio).toBeCloseTo(4 / 3)
    expect(screen.queryByTestId('place-cover-typographic')).toBeNull()
    expect(screen.getByRole('button', { name: 'overlay' })).toBeTruthy()
  })
})

describe('StatusPill (Mada)', () => {
  it('closed: hollow dot (ring, transparent fill) and still shows the words', () => {
    renderUi(<StatusPill status={{ openNow: false }} />)
    const dot = StyleSheet.flatten(screen.getByTestId('status-dot').props.style)
    expect(dot.borderWidth).toBe(2)
    expect(dot.backgroundColor).toBe('transparent')
    expect(screen.getByLabelText(/.+/)).toBeTruthy()
  })

  it('open: filled dot', () => {
    renderUi(<StatusPill status={{ openNow: true }} />)
    const dot = StyleSheet.flatten(screen.getByTestId('status-dot').props.style)
    expect(dot.borderWidth).toBeUndefined()
    expect(dot.backgroundColor).toBeTruthy()
  })
})

describe('CategoryTiles featured', () => {
  const categories = [cat('pharmacy', 'صيدليات', true), cat('cafe', 'كافيهات'), cat('gym', 'جيم')]

  it('moves the featured tile first', () => {
    renderUi(<CategoryTiles categories={categories} onPress={() => {}} featured="gym" />)
    const labels = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)
    expect(labels).toEqual(['جيم', 'صيدليات', 'كافيهات'])
  })

  it('doctors can be featured; without featured the order is unchanged', () => {
    const { unmount } = renderUi(
      <CategoryTiles categories={categories} onPress={() => {}} onDoctorsPress={() => {}} featured="doctors" />,
    )
    expect(screen.getAllByRole('button')[0].props.accessibilityLabel).toBe('دكاترة')
    unmount()
    renderUi(<CategoryTiles categories={categories} onPress={() => {}} onDoctorsPress={() => {}} />)
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      'صيدليات',
      'دكاترة',
      'كافيهات',
      'جيم',
    ])
  })
})
