import { Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface ButtonProps {
  label: string
  /** Screen-reader name when the visible text is a hint rather than the action itself. */
  a11yLabel?: string
  onPress?: () => void
  disabled?: boolean
  /** primary: lime, one per screen. secondary: outlined. text: underlined link-style. danger: red outline. */
  variant?: 'primary' | 'secondary' | 'text' | 'danger'
  testID?: string
  /** Drawn inside the button, before the label. */
  icon?: keyof typeof Ionicons.glyphMap
}

/** Primary is 64 high, everything else 56 (outdoor, one hand, gloves). */
export function Button({ label, a11yLabel, onPress, disabled, variant = 'primary', testID, icon }: ButtonProps) {
  const { colors } = useTheme()
  const primary = variant === 'primary'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: primary ? 64 : 56,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: space.xl,
        borderRadius: radius.xl,
        borderWidth: variant === 'text' ? 0 : 2,
        borderColor: disabled
          ? colors.separator
          : primary
            ? colors.brandEdge
            : variant === 'danger'
              ? colors.danger
              : colors.separator,
        backgroundColor: disabled
          ? colors.surface2
          : primary
            ? pressed
              ? colors.brandPressed
              : colors.brand
            : pressed
              ? colors.surface2
              : 'transparent',
        shadowColor: colors.brand,
        shadowOpacity: primary && !disabled ? 0.45 : 0,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 0 },
        elevation: 0,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm }}>
        {icon ? (
          <Ionicons
            name={icon}
            size={24}
            color={disabled ? colors.ink3 : primary ? colors.onBrand : variant === 'danger' ? colors.danger : colors.ink}
          />
        ) : null}
<AppText
          variant={primary ? 'button' : 'headline'}
          tone={disabled ? 'ink3' : primary ? 'onBrand' : variant === 'danger' ? 'danger' : variant === 'text' ? 'ink2' : 'ink'}
          center
          style={variant === 'text' ? { textDecorationLine: 'underline' } : undefined}
        >
          {label}
        </AppText>
      </View>
    </Pressable>
  )
}
