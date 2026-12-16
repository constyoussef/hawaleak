import { useCategoryAccent } from '@/components/ui'
import { consumerPalettes } from '@hawaleak/tokens'
import { contrastRatio, useTheme, withAlpha, type SchemeName } from '@/theme'

export interface Tint {
  /** The category colour for glyphs, rules and large type. */
  fg: string
  /** Soft wash of it (12 to 16 percent). */
  soft: string
  /** A solid fill in the category colour. */
  solid: string
  /** Text and glyphs that sit on `solid` (>= 4.5:1, whichever colour of the two ends reads better). */
  onSolid: string
}

/** The two ends a label on a solid tint can take: the light surface, or the dark canvas. */
const LIGHT_END = consumerPalettes.light.surface
const DARK_END = consumerPalettes.dark.canvas

/** The label colour with the better contrast on a solid fill. */
export function onSolidFor(fill: string): string {
  return contrastRatio(LIGHT_END, fill) >= contrastRatio(DARK_END, fill) ? LIGHT_END : DARK_END
}

/** A tint from one foreground colour. */
export function tintFrom(fg: string, scheme: SchemeName): Tint {
  return { fg, soft: withAlpha(fg, scheme === 'dark' ? 0.16 : 0.12), solid: fg, onSolid: onSolidFor(fg) }
}

/** A category's colours for a world: the `colorKey` tint, plus the readable text colour for a solid fill of it. */
export function useTint(colorKey: string | null | undefined): Tint {
  const { scheme } = useTheme()
  const accent = useCategoryAccent(colorKey)
  return { ...tintFrom(accent.fg, scheme), soft: accent.bg }
}

/** A world's own accent: a function of the scheme that returns its colour (see `World.accent`). */
export type Accent = (scheme: SchemeName) => string

/** The tint of a world that defines its own accent instead of using its category's `colorKey`. */
export function useAccentTint(accent: Accent): Tint {
  const { scheme } = useTheme()
  return tintFrom(accent(scheme), scheme)
}
