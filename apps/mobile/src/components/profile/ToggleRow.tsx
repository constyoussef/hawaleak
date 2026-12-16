import { StyleSheet, Switch, View } from 'react-native'
import type { Ionicons } from '@expo/vector-icons'
import { AppText } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { space, useTheme } from '@/theme'
import { RowIcon } from './RowIcon'

/** A row with an on/off switch (the whole row reads as one switch to screen readers). */
export function ToggleRow({
  icon,
  title,
  subtitle,
  value,
  onChange,
}: {
  icon: keyof typeof Ionicons.glyphMap
  title: string
  subtitle?: string
  value: boolean
  onChange: (next: boolean) => void
}) {
  const { colors } = useTheme()
  return (
    <View style={styles.row} accessible={false}>
      <RowIcon name={icon} />
      <View style={styles.texts}>
        <AppText variant="headline">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" color="ink2">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <Switch
        accessibilityRole="switch"
        accessibilityLabel={title}
        accessibilityState={{ checked: value }}
        value={value}
        onValueChange={(next) => {
          haptics.light()
          onChange(next)
        }}
        trackColor={{ false: colors.surface3, true: colors.brand }}
        thumbColor={colors.knob}
        ios_backgroundColor={colors.surface3}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  texts: { flex: 1, gap: space.hair },
})
