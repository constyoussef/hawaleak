import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { AppText, IconButton } from '@/components/ui'
import { useSearchStrings } from '@/i18n/search'
import { useRecentSearchStore } from '@/store/useRecentSearchStore'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

/**
 * The last searches made on this device: tap one to search it again, "x"
 * removes it, "Clear all" empties the list. Renders nothing when empty.
 */
export function RecentSearches({ onPick }: { onPick: (q: string) => void }) {
  const s = useSearchStrings()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const recent = useRecentSearchStore((st) => st.recent)
  const remove = useRecentSearchStore((st) => st.remove)
  const clear = useRecentSearchStore((st) => st.clear)
  if (recent.length === 0) return null
  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <AppText variant="label" color="ink2" accessibilityRole="header" style={styles.title}>
          {s.recent.title}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.recent.clear}
          onPress={clear}
          hitSlop={8}
          style={styles.clear}
        >
          <AppText variant="label" color="brandText">
            {s.recent.clear}
          </AppText>
        </Pressable>
      </View>
      {recent.map((q) => (
        <View key={q} style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={q}
            onPress={() => onPick(q)}
            style={styles.pick}
          >
            <Ionicons name="time-outline" size={20} color={colors.ink3} />
            <AppText variant="body" numberOfLines={1} style={styles.text}>
              {q}
            </AppText>
          </Pressable>
          <IconButton
            icon="close"
            iconSize={18}
            accessibilityLabel={s.recent.remove({ query: q })}
            onPress={() => remove(q)}
          />
        </View>
      ))}
    </View>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    wrap: { gap: space.xs },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { flexShrink: 1 },
    clear: { minHeight: 44, justifyContent: 'center' },
    row: { flexDirection: 'row', alignItems: 'center' },
    pick: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
    },
    text: { flex: 1 },
  })
