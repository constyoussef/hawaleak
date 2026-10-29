import { StyleSheet, type ViewProps } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

/**
 * Full-screen, touch-transparent layer whose bottom edge sits above the
 * home indicator. The JS tab bar is laid out below the screen, so floating
 * buttons and cards anchored to this bottom edge never hide under it.
 */
export function BottomOverlay({ style, ...props }: ViewProps) {
  return (
    <SafeAreaView
      edges={['bottom']}
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }, style]}
      {...props}
    />
  )
}
