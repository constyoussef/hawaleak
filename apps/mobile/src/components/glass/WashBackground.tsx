import { View, type ViewProps } from 'react-native'
import { useTheme } from '@/theme'

/**
 * Screen background: the canvas plus three soft warm glows for the glass to
 * refract (the mobile twin of loula-store's `body::before` wash). Static —
 * nothing here re-renders on scroll.
 */
export function WashBackground({ style, children, ...props }: ViewProps) {
  const { colors, wash } = useTheme()
  return (
    <View
      style={[
        {
          flex: 1,
          backgroundColor: colors.canvas,
          experimental_backgroundImage: [
            `radial-gradient(ellipse 90% 45% at 12% 6%, ${wash[0]}, transparent)`,
            `radial-gradient(ellipse 80% 40% at 95% 35%, ${wash[1]}, transparent)`,
            `radial-gradient(ellipse 100% 45% at 40% 105%, ${wash[2]}, transparent)`,
          ].join(', '),
        },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  )
}
