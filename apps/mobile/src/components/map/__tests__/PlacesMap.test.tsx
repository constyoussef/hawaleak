import { Platform } from 'react-native'
import { act } from '@testing-library/react-native'
import { PlaceType, type PublicPlace } from '@hawaleak/types'
import { BUILTIN_CATEGORIES } from '@/lib/categories'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { PlacesMap } from '../PlacesMap'

type Props = Record<string, unknown>
const seen: Record<string, Props[]> = {}

jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, {
    glyphMap: { medkit: 1, restaurant: 2 },
    loadFont: () => Promise.resolve(),
  }),
}))
jest.mock('@/lib/mapbox', () => {
  const comp = (name: string) => (props: Props) => {
    ;(seen[name] ??= []).push(props)
    return props.children ?? null
  }
  return {
    MAP_STYLE: { light: 'light', dark: 'dark' },
    loadMapbox: () => ({
      default: {
        MapView: comp('MapView'),
        Camera: comp('Camera'),
        ShapeSource: comp('ShapeSource'),
        CircleLayer: comp('CircleLayer'),
        SymbolLayer: comp('SymbolLayer'),
        MarkerView: comp('MarkerView'),
        Images: comp('Images'),
        Image: comp('Image'),
      },
    }),
  }
})
jest.mock('@/components/ui', () => ({ Arc: () => null }))

const pharmacy = BUILTIN_CATEGORIES.find((c) => c.slug === 'pharmacy')!
const place = {
  id: 'a',
  type: PlaceType.PHARMACY,
  lat: 30.7,
  lng: 31.8,
  category: pharmacy,
  openStatus: { openNow: true },
} as unknown as PublicPlace

const lastLogo = () => {
  const props = seen.MapView[seen.MapView.length - 1]
  return props.logoPosition as { bottom: number; left: number }
}

async function mount(bottom: number) {
  renderUi(
    <PlacesMap
      places={[place]}
      onSelect={() => {}}
      onMapPress={() => {}}
      padding={{ top: 0, bottom }}
    />,
  )
  await act(async () => {})
}

beforeEach(() => {
  for (const k of Object.keys(seen)) delete seen[k]
})

describe('PlacesMap', () => {
  it('labels the map in Arabic', async () => {
    await mount(100)
    expect(seen.MapView[seen.MapView.length - 1].localizeLabels).toEqual({
      locale: 'ar',
    })
  })

  it('keeps logo and attribution above the tab bar inset, on the leading edge', async () => {
    Platform.OS = 'android'
    await mount(100)
    const props = seen.MapView[seen.MapView.length - 1]
    const attribution = props.attributionPosition as { bottom: number }
    expect(attribution.bottom).toBeGreaterThan(100)
    expect(lastLogo().bottom).toBe(attribution.bottom)
    // `left` is the leading edge (right under RTL), opposite the recenter button.
    expect(props.attributionPosition).toHaveProperty('left')
    expect(lastLogo()).toHaveProperty('left')
  })

  it('sits higher while a place card is open', async () => {
    Platform.OS = 'android'
    await mount(100)
    const closed = lastLogo().bottom
    await mount(100 + 188)
    expect(lastLogo().bottom - closed).toBe(188)
  })

  it('registers one glyph image per needed icon once the font is ready', async () => {
    await mount(100)
    expect(seen.Image.map((p) => p.name)).toEqual([`pin-${pharmacy.icon}`])
    expect(seen.SymbolLayer.some((p) => p.id === 'place-pin-glyphs')).toBe(true)
  })
})
