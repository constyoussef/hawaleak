import { StyleSheet } from 'react-native'
import { screen } from '@testing-library/react-native'
import { Text } from '..'
import { renderUi } from './testUtils'
import {
  FONT_REACH,
  bleedFor,
  bleedForVariant,
  bleedStyle,
  boxRoom,
  typeScale,
  type TypeVariant,
} from '@/theme'

const variants = Object.keys(typeScale) as TypeVariant[]

describe('bleedFor', () => {
  it.each(variants)('%s: box plus bleed covers the glyph reach, top and bottom', (v) => {
    const s = typeScale[v]
    const m = FONT_REACH[s.fontFamily]
    const room = boxRoom(s.fontFamily, s.fontSize, s.lineHeight)
    const b = bleedForVariant(v)
    expect(room).not.toBeNull()
    expect(room!.top + b.top).toBeGreaterThanOrEqual(m.up * s.fontSize - 1e-6)
    expect(room!.bottom + b.bottom).toBeGreaterThanOrEqual(m.down * s.fontSize - 1e-6)
    expect(Number.isInteger(b.top)).toBe(true)
    expect(Number.isInteger(b.bottom)).toBe(true)
  })

  it('gives display at least 11pt at the bottom, label at least 1', () => {
    expect(bleedForVariant('display').bottom).toBeGreaterThanOrEqual(11)
    expect(bleedForVariant('label').bottom).toBeGreaterThanOrEqual(1)
  })

  it('grows with the font scale and still covers the reach', () => {
    const s = typeScale.display
    const m = FONT_REACH[s.fontFamily]
    const b1 = bleedForVariant('display', 1)
    const b2 = bleedForVariant('display', 1.3)
    expect(b2.bottom).toBeGreaterThan(b1.bottom)
    const room = boxRoom(s.fontFamily, s.fontSize * 1.3, s.lineHeight * 1.3)!
    expect(room.bottom + b2.bottom).toBeGreaterThanOrEqual(m.down * s.fontSize * 1.3 - 1e-6)
  })

  it('is zero for an unknown font', () => {
    expect(bleedFor('System', 16, 24)).toEqual({ top: 0, bottom: 0 })
  })
})

describe('bleedStyle', () => {
  const base = { ...typeScale.display }
  it('nets to zero vertical margin box when the caller passes nothing', () => {
    const o = bleedStyle(base)!
    expect((o.marginTop as number) + (o.paddingTop as number)).toBe(0)
    expect((o.marginBottom as number) + (o.paddingBottom as number)).toBe(0)
  })

  it('adds to caller margin and padding (any precedence form)', () => {
    const b = bleedForVariant('display')
    const o = bleedStyle({ ...base, marginTop: 8, paddingBottom: 4, marginVertical: 2 })!
    expect(o.marginTop).toBe(8 - b.top)
    expect(o.marginBottom).toBe(2 - b.bottom)
    expect(o.paddingTop).toBe(b.top)
    expect(o.paddingBottom).toBe(4 + b.bottom)
    const p = bleedStyle({ ...base, padding: 6, margin: 3 })!
    expect(p.paddingTop).toBe(6 + b.top)
    expect(p.marginBottom).toBe(3 - b.bottom)
  })

  it('grows a fixed height so the margin box is unchanged', () => {
    const b = bleedForVariant('display')
    expect(bleedStyle({ ...base, height: 60 })!.height).toBe(60 + b.top + b.bottom)
  })

  it('backs off for backgrounds, borders and non-numeric spacing', () => {
    expect(bleedStyle({ ...base, backgroundColor: 'red' })).toBeNull()
    expect(bleedStyle({ ...base, borderWidth: 1 })).toBeNull()
    expect(bleedStyle({ ...base, marginTop: 'auto' })).toBeNull()
  })
})

describe('Text', () => {
  const flat = (id: string) =>
    StyleSheet.flatten(screen.getByTestId(id).props.style) as Record<string, number>

  it('keeps its net vertical margin box unchanged', () => {
    renderUi(<Text testID="t" variant="display">محتاج إيه؟</Text>)
    const s = flat('t')
    expect(s.paddingTop + s.marginTop).toBe(0)
    expect(s.paddingBottom + s.marginBottom).toBe(0)
    expect(s.paddingBottom).toBeGreaterThanOrEqual(11)
  })

  it('preserves caller margin and padding', () => {
    renderUi(
      <Text testID="t" variant="label" style={{ marginTop: 10, paddingBottom: 5 }}>
        فاتح دلوقتي
      </Text>,
    )
    const s = flat('t')
    const b = bleedForVariant('label')
    expect(s.marginTop).toBe(10 - b.top)
    expect(s.paddingTop + s.marginTop).toBe(10)
    expect(s.paddingBottom + s.marginBottom).toBe(5)
  })
})
