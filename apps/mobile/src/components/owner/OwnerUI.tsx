import type { ReactNode } from 'react'
import {
  ActivityIndicator,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputProps,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { AppText } from '@/components/ui'
import { radius, space, typeScale, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Big solid button. `tone="danger"` for "close", `soft` for secondary actions. */
export function BigButton({
  label,
  onPress,
  busy,
  disabled,
  tone = 'brand',
}: {
  label: string
  onPress: () => void
  busy?: boolean
  disabled?: boolean
  tone?: 'brand' | 'soft' | 'danger'
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const bg =
    tone === 'brand' ? colors.brand : tone === 'danger' ? colors.danger : colors.surface2
  const fg = tone === 'soft' ? 'ink' : 'onBrand'
  return (
    <TouchableOpacity
      style={[styles.big, { backgroundColor: bg }, (disabled || busy) && styles.disabled]}
      disabled={disabled || busy}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
    >
      {busy ? (
        <ActivityIndicator color={tone === 'soft' ? colors.ink : colors.onBrand} />
      ) : (
        <AppText variant="headline" color={fg}>
          {label}
        </AppText>
      )}
    </TouchableOpacity>
  )
}

/** Label + input, big enough to type in with a thumb. */
export function Field({
  label,
  hint,
  style,
  ...input
}: { label: string; hint?: string } & TextInputProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.field}>
      <AppText variant="label">{label}</AppText>
      <TextInput
        style={[styles.input, input.multiline && styles.multiline, style]}
        placeholderTextColor={colors.ink3}
        {...input}
      />
      {hint ? (
        <AppText variant="caption" color="ink2">
          {hint}
        </AppText>
      ) : null}
    </View>
  )
}

/** Big tappable row: icon, label (and sub-line), chevron. */
export function MenuRow({
  icon,
  label,
  sub,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap
  label: string
  sub?: string
  onPress: () => void
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.8} accessibilityRole="button">
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={24} color={colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="headline">{label}</AppText>
        {sub ? (
          <AppText variant="caption" color="ink2" numberOfLines={1}>
            {sub}
          </AppText>
        ) : null}
      </View>
      <Ionicons name="chevron-back" size={20} color={colors.ink3} />
    </TouchableOpacity>
  )
}

/** Scrolling form page body + pinned footer for the save button. */
export function FormFooter({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(makeStyles)
  return <View style={styles.footer}>{children}</View>
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    big: {
      minHeight: 58,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: space.xl,
    },
    disabled: { opacity: 0.5 },
    field: { gap: space.xs },
    input: {
      ...typeScale.body,
      minHeight: 52,
      borderRadius: radius.md,
      paddingHorizontal: space.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      color: t.colors.ink,
      textAlign: 'right',
    },
    multiline: { minHeight: 110, paddingTop: space.md, textAlignVertical: 'top' },
    row: {
      minHeight: 68,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.lg,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    rowIcon: {
      width: 44,
      height: 44,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brandSoft,
    },
    footer: {
      padding: space.lg,
      gap: space.sm,
      borderTopWidth: 1,
      borderTopColor: t.colors.hairline,
      backgroundColor: t.colors.canvas,
    },
  })
