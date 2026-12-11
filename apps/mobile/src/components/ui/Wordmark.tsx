import { StyleSheet, View } from 'react-native'
import { Arc } from './Arc'
import { Text } from './Text'

export interface WordmarkProps {
  /** Hides the dot-and-arc mark (e.g. where it would crowd a header). */
  markless?: boolean
}

/** حواليك in Alexandria ExtraBold, in ink, with the dot-and-arc mark. */
export function Wordmark({ markless = false }: WordmarkProps) {
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="حواليك">
      <Text variant="wordmark" color="ink">
        حواليك
      </Text>
      {markless ? null : <Arc size={22} thickness={2.5} rotate={-20} dot={8} />}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
})
