import { StyleSheet, type ViewProps } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

/**
 * Full-screen, touch-transparent layer whose bottom edge sits above the
 * tab bar / home indicator. The native SafeAreaView measures the real
 * inset (it includes the system tab bar), so floating buttons and cards
 * anchored to its bottom never hide under the glass bar.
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
