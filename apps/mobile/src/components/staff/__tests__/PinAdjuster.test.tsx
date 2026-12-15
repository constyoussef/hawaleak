import { act, fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { PinAdjuster, accuracyCircleRadius } from '../PinAdjuster'

type Props = Record<string, unknown>
const seen: Record<string, Props[]> = {}
const mockSetCamera = jest.fn()
let mockMapbox = true

jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/lib/mapbox', () => {
  const React = require('react')
  const comp = (name: string) => (props: Props) => {
    ;(seen[name] ??= []).push(props)
    return (props.children as never) ?? null
  }
  const Camera = React.forwardRef((props: Props, ref: unknown) => {
    React.useImperativeHandle(ref, () => ({ setCamera: mockSetCamera }))
    ;(seen.Camera ??= []).push(props)
    return null
  })
  return {
    MAP_STYLE: { light: 'light', dark: 'dark' },
    loadMapbox: () =>
      mockMapbox
        ? { default: { MapView: comp('MapView'), Camera, ShapeSource: comp('ShapeSource'), CircleLayer: comp('CircleLayer') } }
        : null,
  }
})

const FIX = { lat: 30.5, lng: 31.8 }
const idle = (lat: number, lng: number) => {
  const props = seen.MapView[seen.MapView.length - 1]
  act(() => (props.onMapIdle as (s: unknown) => void)({ properties: { center: [lng, lat] } }))
}

beforeEach(() => {
  mockMapbox = true
  for (const k of Object.keys(seen)) delete seen[k]
  jest.clearAllMocks()
})

describe('PinAdjuster', () => {
  it('renders nothing when Mapbox cannot run (the form stays GPS-only)', () => {
    mockMapbox = false
    renderUi(<PinAdjuster {...FIX} fixLat={FIX.lat} fixLng={FIX.lng} onMove={jest.fn()} />)
    expect(screen.queryByTestId('pin-adjuster-map')).toBeNull()
    expect(screen.queryByText('حرّك الخريطة لو الدبوس مش على الباب')).toBeNull()
  })

  it('passes a panned centre up, and says so once it is further than 5 m', () => {
    const onMove = jest.fn()
    const view = renderUi(<PinAdjuster {...FIX} fixLat={FIX.lat} fixLng={FIX.lng} accuracyM={8} onMove={onMove} />)
    expect(screen.queryByText('تم تعديل الموقع يدويًا')).toBeNull()
    // ~1 m of rounding noise is not a move.
    idle(FIX.lat + 0.000004, FIX.lng)
    expect(onMove).not.toHaveBeenCalled()
    idle(FIX.lat + 0.0003, FIX.lng)
    expect(onMove).toHaveBeenCalledWith({ lat: FIX.lat + 0.0003, lng: FIX.lng })
    view.unmount()
    renderUi(<PinAdjuster lat={FIX.lat + 0.0003} lng={FIX.lng} fixLat={FIX.lat} fixLng={FIX.lng} accuracyM={8} onMove={onMove} />)
    expect(screen.getByText('تم تعديل الموقع يدويًا')).toBeTruthy()
  })

  it('"back to GPS" recentres on the fix and moves the pin back', () => {
    const onMove = jest.fn()
    renderUi(<PinAdjuster lat={FIX.lat + 0.0003} lng={FIX.lng} fixLat={FIX.lat} fixLng={FIX.lng} onMove={onMove} />)
    fireEvent.press(screen.getByText('رجّع لموقع الـ GPS'))
    expect(onMove).toHaveBeenCalledWith(FIX)
    expect(mockSetCamera).toHaveBeenCalledWith(expect.objectContaining({ centerCoordinate: [FIX.lng, FIX.lat] }))
  })

  it('draws the accuracy circle only when the fix has one', () => {
    renderUi(<PinAdjuster {...FIX} fixLat={FIX.lat} fixLng={FIX.lng} onMove={jest.fn()} />)
    expect(seen.CircleLayer).toBeUndefined()
    renderUi(<PinAdjuster {...FIX} fixLat={FIX.lat} fixLng={FIX.lng} accuracyM={12} onMove={jest.fn()} />)
    expect(seen.CircleLayer).toHaveLength(1)
  })
})

describe('accuracyCircleRadius', () => {
  it('scales with zoom and with the accuracy', () => {
    const r = accuracyCircleRadius(30.5, 10) as unknown as [string, unknown, unknown, number, number, number, number]
    expect(r[0]).toBe('interpolate')
    // At zoom 18 and ~30 N, 10 m is about 10 / (0.298 * cos) ≈ 38 px.
    const px18 = r[4] * 2 ** 18
    expect(px18).toBeGreaterThan(30)
    expect(px18).toBeLessThan(50)
    const double = accuracyCircleRadius(30.5, 20) as unknown as typeof r
    expect(double[4]).toBeCloseTo(r[4] * 2, 12)
  })
})
