import { Pressable, StyleSheet, View } from 'react-native'
import { space } from '@/theme'
import { Text } from './Text'

export interface SectionHeaderProps {
  title: string
  action?: { label: string; onPress: () => void }
}

/** Title (and an optional "see all" action) above a block of content. */
export function SectionHeader({ title, action }: SectionHeaderProps) {
  return (
    <View style={styles.row}>
      <Text variant="title2" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} hitSlop={8}>
          <Text variant="label" color="accent">
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { flex: 1 },
})
