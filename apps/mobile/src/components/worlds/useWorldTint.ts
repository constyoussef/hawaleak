import { useCategoryAccent } from '@/components/ui'
import { useTheme } from '@/theme'
import { tintFrom, type Tint } from './shared/tint'
import { worldFor, type WorldRef } from './registry'

/**
 * The tint of a category's world, for anything outside the world that shows
 * it (home tiles and rows): the world's own accent when it has one, else the
 * category's `colorKey`. A world looks the same before and after the tap.
 */
export function useWorldTint(category: WorldRef & { colorKey: string }): Tint {
  const { scheme } = useTheme()
  const accent = useCategoryAccent(category.colorKey)
  const own = worldFor(category).accent
  return own ? tintFrom(own(scheme), scheme) : { ...tintFrom(accent.fg, scheme), soft: accent.bg }
}
