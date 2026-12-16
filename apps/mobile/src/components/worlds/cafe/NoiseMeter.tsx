import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui'
import { useWorldsStrings } from '@/i18n/worlds'
import { radius, space, useTheme } from '@/theme'
import type { Tint } from '../shared/tint'

/**
 * A small drawn meter of how loud a place is: one bar per option of the
 * `noiseLevel` field (so a new option just adds a bar), the first `index + 1`
 * filled and growing taller. The label is the option's own words; the bars
 * never carry the meaning alone.
 */
export function NoiseMeter({
  index,
  count,
  label,
  tint,
}: {
  index: number
  count: number
  label: string
  tint: Tint
}) {
  const { colors } = useTheme()
  const t = useWorldsStrings()
  return (
    <View accessible accessibilityLabel={t.cafe.noiseMeterA11y({ label })} style={styles.row}>
      <View style={styles.bars}>
        {Array.from({ length: count }, (_, i) => (
          <View
            key={i}
            style={[styles.bar, { height: 6 + i * 4, backgroundColor: i <= index ? tint.fg : colors.surface3 }]}
          />
        ))}
      </View>
      <Text variant="caption" color="ink2" numberOfLines={1}>
        {label}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 22 },
  bar: { width: 5, borderRadius: radius.xs },
})
