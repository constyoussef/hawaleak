import { Image, ScrollView, StyleSheet } from 'react-native'
import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { MENU_ZOOM, MenuViewer } from '../MenuViewer'

jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))

const URI = 'https://x.test/menu.jpg'
const open = (onClose = jest.fn()) => {
  renderUi(<MenuViewer visible uri={URI} onClose={onClose} />)
  return onClose
}

describe('MenuViewer', () => {
  it('renders nothing while closed', () => {
    renderUi(<MenuViewer visible={false} uri={URI} onClose={jest.fn()} />)
    expect(screen.queryByTestId('menu-viewer')).toBeNull()
  })

  it('shows the whole image contained, with a spinner until it loads', () => {
    open()
    const image = screen.getByTestId('menu-image')
    expect(image.props.resizeMode).toBe('contain')
    expect(image.props.source).toEqual({ uri: URI })
    expect(screen.getByTestId('menu-spinner')).toBeTruthy()
    fireEvent(image, 'load')
    expect(screen.queryByTestId('menu-spinner')).toBeNull()
  })

  it('closes with the close button', () => {
    const onClose = open()
    fireEvent.press(screen.getByRole('button', { name: 'إغلاق' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('pinches on iOS: the outer scroll view allows zoom up to 4x', () => {
    open()
    const zoomable = screen.UNSAFE_getAllByType(ScrollView).find((s) => s.props.maximumZoomScale === 4)
    expect(zoomable).toBeTruthy()
    expect(zoomable!.props.minimumZoomScale).toBe(1)
  })

  it('the zoom button toggles 1x and 2.5x', () => {
    open()
    fireEvent(screen.getByTestId('menu-image'), 'load')
    const size = () => StyleSheet.flatten(screen.getByTestId('menu-image').props.style)
    const fit = size()
    fireEvent.press(screen.getByRole('button', { name: 'تكبير المنيو' }))
    expect(size().width).toBeCloseTo(fit.width * MENU_ZOOM)
    expect(size().height).toBeCloseTo(fit.height * MENU_ZOOM)
    fireEvent.press(screen.getByRole('button', { name: 'تصغير المنيو' }))
    expect(size()).toEqual(fit)
  })

  it('scrolls both ways when zoomed (a horizontal scroll view inside the vertical one)', () => {
    open()
    const scrolls = screen.UNSAFE_getAllByType(ScrollView)
    expect(scrolls.some((s) => s.props.horizontal)).toBe(true)
    expect(scrolls.some((s) => !s.props.horizontal)).toBe(true)
  })

  it('shows an error with a retry when the image fails, then loads again', () => {
    open()
    fireEvent(screen.getByTestId('menu-image'), 'error')
    expect(screen.getByText('تعذر تحميل المنيو')).toBeTruthy()
    expect(screen.queryByTestId('menu-image')).toBeNull()
    expect(screen.queryByRole('button', { name: 'تكبير المنيو' })).toBeNull()
    fireEvent.press(screen.getByText('إعادة المحاولة'))
    expect(screen.getByTestId('menu-image')).toBeTruthy()
    expect(screen.getByTestId('menu-spinner')).toBeTruthy()
    expect(screen.UNSAFE_getAllByType(Image).length).toBeGreaterThan(0)
  })

  it('the close button stays available on the error state', () => {
    const onClose = open()
    fireEvent(screen.getByTestId('menu-image'), 'error')
    fireEvent.press(screen.getByRole('button', { name: 'إغلاق' }))
    expect(onClose).toHaveBeenCalled()
  })
})
