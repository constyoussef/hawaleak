import { View, type ViewProps } from 'react-native'
import { GlassContainer } from 'expo-glass-effect'
import { useTheme } from '@/theme'
import { resolveGlassMode } from './glassMode'

/**
 * Groups neighbouring Glass shapes (chip rows, floating button clusters) so
 * they merge and morph together on iOS 26. A plain View everywhere else.
 */
export function GlassGroup({
  spacing = 8,
  ...props
}: ViewProps & { spacing?: number }) {
  const { reduceTransparency } = useTheme()
  if (resolveGlassMode(reduceTransparency) === 'liquid') {
    return <GlassContainer spacing={spacing} {...props} />
  }
  return <View {...props} />
}
