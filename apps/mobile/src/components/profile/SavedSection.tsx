import { useMemo } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SectionHeader } from '@/components/ui'
import { MiniPlaceCard } from '@/components/home/MiniPlaceCard'
import { usePlacesByIds } from '@/hooks/usePlaces'
import { useAccountStrings } from '@/i18n/account'
import { useSavedStore } from '@/store/useSavedStore'
import { space } from '@/theme'

/** Most saved places shown here; «الكل» opens the full list (`/saved`). */
export const SAVED_PREVIEW = 10

/**
 * «اللي حفظته»: saved places as a small horizontal row of cards. Renders
 * nothing when none are saved (the quick tile carries the count).
 */
export function SavedSection({ margin = 0 }: { margin?: number }) {
  const s = useAccountStrings().saved
  const router = useRouter()
  // Select the stored object (stable reference); a fresh Object.keys() array
  // from the selector would re-render forever under zustand 5.
  const saved = useSavedStore((st) => st.saved)
  const ids = useMemo(() => Object.keys(saved).slice(-SAVED_PREVIEW).reverse(), [saved])
  const { places } = usePlacesByIds(ids)
  if (ids.length === 0 || places.length === 0) return null

  return (
    <View style={styles.section}>
      <SectionHeader title={s.title} action={{ label: s.all, onPress: () => router.push('/saved') }} />
      {/* Bleeds to the screen edges so cards scroll under the margin. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -margin }}
        contentContainerStyle={[styles.strip, { paddingHorizontal: margin }]}
      >
        {places.map((p) => (
          <MiniPlaceCard key={p.id} place={p} />
        ))}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  strip: { gap: space.sm },
})
