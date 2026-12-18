import { useMemo } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { CategoryIcon, SectionHeader, Text } from '@/components/ui'
import { usePlacesByIds } from '@/hooks/usePlaces'
import { useHomeStrings } from '@/i18n/home'
import { placeCategory } from '@/lib/categories'
import { displayName } from '@/lib/format'
import { useSavedStore } from '@/store/useSavedStore'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

/** Most saved places shown on home; "All" opens the full list. */
export const SAVED_LIMIT = 10

/**
 * For returning users: the places saved on this device as a row of compact
 * chips. Renders nothing when none are saved or while they load.
 */
export function SavedStrip({ margin }: { margin: number }) {
  const s = useHomeStrings()
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const saved = useSavedStore((st) => st.saved)
  const ids = useMemo(() => Object.keys(saved).slice(0, SAVED_LIMIT), [saved])
  const { places } = usePlacesByIds(ids)
  if (places.length === 0) return null
  return (
    <View style={styles.section}>
      <SectionHeader
        title={s.savedTitle}
        action={{ label: s.allAction, onPress: () => router.push('/saved') }}
      />
      {/* Bleeds to the screen edges so chips scroll under the margin. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -margin }}
        contentContainerStyle={[styles.strip, { paddingHorizontal: margin }]}
      >
        {places.map((p) => (
          <Chip key={p.id} place={p} onPress={() => router.push(`/place/${p.id}`)} />
        ))}
      </ScrollView>
    </View>
  )
}

function Chip({ place, onPress }: { place: PublicPlace; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles)
  const category = placeCategory(place)
  const name = displayName(place)
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} style={styles.chip}>
      <CategoryIcon icon={category.icon} colorKey={category.colorKey} size={28} />
      <Text variant="label" numberOfLines={1} style={styles.name}>
        {name}
      </Text>
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    section: { gap: space.lg },
    strip: { gap: space.sm },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      minHeight: 44,
      maxWidth: 160,
      paddingHorizontal: space.md,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    name: { flexShrink: 1 },
  })
