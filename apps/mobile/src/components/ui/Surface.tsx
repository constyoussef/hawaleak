import {
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native'
import { radius as radii, useTheme } from '@/theme'

export interface SurfaceProps extends ViewProps {
  /** card: list cards · raised: floating (search pill, map card, tab bar) · sunken: tracks and inner panels. */
  variant?: 'card' | 'raised' | 'sunken'
  radius?: number
  style?: StyleProp<ViewStyle>
}

/** Opaque surface with an elevation shadow; identical on iOS and Android. In dark mode raised surfaces also get the 1px separator border. */
export function Surface({
  variant = 'card',
  radius = radii.lg,
  style,
  ...props
}: SurfaceProps) {
  const { colors, elevation, scheme } = useTheme()
  const look: ViewStyle =
    variant === 'sunken'
      ? { backgroundColor: colors.surface2 }
      : {
          backgroundColor: colors.surface,
          ...(variant === 'card' || scheme === 'dark'
            ? { borderWidth: 1, borderColor: colors.separator }
            : null),
          ...elevation[variant === 'raised' ? 'raised' : 'card'],
        }
  return <View style={[{ borderRadius: radius }, look, style]} {...props} />
}
