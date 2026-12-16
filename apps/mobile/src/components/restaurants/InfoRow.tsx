import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocale } from '@hawaleak/i18n'
import { CategoryIcon, Text, type IconName } from '@/components/ui'
import { AnimatedPressable } from '@/components/ui/usePress'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

export /** An icon disc, the text, and (when it does something) a chevron. Long text wraps instead of being cut. */
function InfoRow({
  icon,
  title,
  label,
  onPress,
  accessibilityLabel,
}: {
  icon: IconName
  title: string
  label?: string
  onPress?: () => void
  accessibilityLabel?: string
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { isRTL } = useLocale()
  const t = useRestaurantsStrings()
  const body = (
    <>
      <CategoryIcon icon={icon} colorKey="orange" size={40} />
      <View style={styles.infoText}>
        <Text variant="body">{title}</Text>
        {label ? (
          <Text variant="caption" color="ink2">
            {label}
          </Text>
        ) : null}
      </View>
      {onPress ? (
        <Ionicons
          name={isRTL ? 'chevron-back' : 'chevron-forward'}
          size={18}
          color={colors.ink3}
        />
      ) : null}
    </>
  )
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={[title, label].filter(Boolean).join(t.commaSeparator)} style={styles.infoRow}>
        {body}
      </View>
    )
  }
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={styles.infoRow}
    >
      {body}
    </AnimatedPressable>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 64,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
    },
    infoText: { flex: 1, gap: space.hair },
  })
