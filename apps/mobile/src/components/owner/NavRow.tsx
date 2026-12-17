import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocale } from '@hawaleak/i18n'
import { Text, type IconName } from '@/components/ui'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Owner navigation row: surface2 icon disc, bodyLarge title, optional subtitle, chevron that flips in RTL. */
export function NavRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
}: {
  icon: IconName
  title: string
  subtitle?: string
  value?: string
  onPress: () => void
}) {
  const { colors } = useTheme()
  const { isRTL } = useLocale()
  const styles = useThemedStyles(makeStyles)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.disc}>
        <Ionicons name={icon} size={20} color={colors.ink} />
      </View>
      <View style={styles.texts}>
        <Text variant="bodyLarge" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="bodySmall" color="ink2" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="bodySmall" color="ink2" numberOfLines={1} style={styles.value}>
          {value}
        </Text>
      ) : null}
      <Ionicons
        name={isRTL ? 'chevron-back' : 'chevron-forward'}
        size={20}
        color={colors.ink2}
      />
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 64,
      paddingVertical: space.sm,
    },
    pressed: { backgroundColor: t.colors.surface2 },
    disc: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface2,
    },
    texts: { flex: 1 },
    value: { maxWidth: '35%' },
  })
