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
      <Text variant="sectionHeading" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} style={styles.action}>
          <Text variant="label" color="brandText">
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
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
})
