import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { Text, type TextColor } from './Text'

export interface NumeralProps {
  /** The number as shown, e.g. "350", "1.2", "200". */
  value: string
  /** The unit after it, e.g. "م", "كم", "ج". */
  unit?: string
  size?: 'md' | 'lg'
  color?: TextColor
  style?: StyleProp<ViewStyle>
  /** Read as one phrase, e.g. "350 متر". Defaults to value + unit. */
  accessibilityLabel?: string
}

/**
 * "The answer" in Mada: a distance, fee or count in Alexandria with tabular
 * digits, and its unit small beside it. The digits stay left-to-right inside
 * the RTL row.
 */
export function Numeral({
  value,
  unit,
  size = 'md',
  color = 'ink',
  style,
  accessibilityLabel,
}: NumeralProps) {
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel ?? [value, unit].filter(Boolean).join(' ')}
      style={[styles.row, style]}
    >
      <Text
        variant={size === 'lg' ? 'numeralLarge' : 'numeral'}
        color={color}
        style={styles.value}
      >
        {`⁦${value}⁩`}
      </Text>
      {unit ? (
        <Text variant={size === 'lg' ? 'caption' : 'micro'} color="ink2" dense>
          {unit}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', gap: 3, flexShrink: 0 },
  value: { writingDirection: 'ltr' },
})
