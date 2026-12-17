import { StyleSheet, View } from 'react-native'
import { useUiStrings } from '@/i18n/ui'
import { Arc } from './Arc'
import { Text } from './Text'

export interface WordmarkProps {
  /** Hides the dot-and-arc mark (e.g. where it would crowd a header). */
  markless?: boolean
}

/** Hawaleak wordmark in Alexandria ExtraBold, in ink, with the dot-and-arc mark. */
export function Wordmark({ markless = false }: WordmarkProps) {
  const ui = useUiStrings()
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel={ui.wordmark}>
      <Text variant="wordmark" color="ink">
        {ui.wordmark}
      </Text>
      {markless ? null : <Arc size={22} thickness={2.5} rotate={-20} dot={8} />}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
})
