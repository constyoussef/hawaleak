import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Chip } from '@/components/ui'
import { space } from '@/theme'
import { useAiMotion } from './motion'

export interface FollowUp {
  id: string
  label: string
  icon: 'time-outline' | 'navigate-outline' | 'map-outline' | 'compass-outline'
  onPress: () => void
}

/** What to ask next: chips that rise in one after the other once the run is done. */
export function AiFollowUps({ items }: { items: ReadonlyArray<FollowUp> }) {
  const { rise } = useAiMotion()
  if (items.length === 0) return null
  return (
    <View testID="ai-followups" style={styles.row}>
      {items.map((item, i) => (
        <Animated.View key={item.id} entering={rise(i + 2)}>
          <Chip label={item.label} icon={item.icon} onPress={item.onPress} />
        </Animated.View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } })
