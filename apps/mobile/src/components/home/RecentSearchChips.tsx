import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { Text } from '@/components/ui'
import { useHomeStrings } from '@/i18n/home'
import { useRecentSearchStore } from '@/store/useRecentSearchStore'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Returning users: the last searches as chips; tapping one runs it on the search screen. Hidden when empty. */
export function RecentSearchChips({ margin }: { margin: number }) {
  const s = useHomeStrings()
  const router = useRouter()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const recent = useRecentSearchStore((st) => st.recent)
  const clear = useRecentSearchStore((st) => st.clear)
  if (recent.length === 0) return null
  return (
    <View testID="home-recent" style={styles.section}>
      <View style={styles.head}>
        <Text variant="sectionHeading" accessibilityRole="header" style={styles.title}>
          {s.recent.title}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.recent.clearLabel}
          onPress={clear}
          style={styles.clear}
        >
          <Text variant="label" color="brandText">
            {s.recent.clear}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ marginHorizontal: -margin }}
        contentContainerStyle={[styles.strip, { paddingHorizontal: margin }]}
      >
        {recent.map((q) => (
          <Pressable
            key={q}
            accessibilityRole="button"
            accessibilityLabel={q}
            onPress={() => router.push({ pathname: '/search', params: { q } })}
            hitSlop={{ top: 2, bottom: 2 }}
            style={styles.chip}
          >
            <Ionicons name="time-outline" size={16} color={colors.ink3} />
            <Text variant="label" dense numberOfLines={1} style={styles.chipText}>
              {q}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    section: { gap: space.sm },
    head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    title: { flex: 1 },
    clear: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
    strip: { gap: space.sm },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      height: 40,
      maxWidth: 200,
      paddingHorizontal: space.md,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
    chipText: { flexShrink: 1 },
  })
