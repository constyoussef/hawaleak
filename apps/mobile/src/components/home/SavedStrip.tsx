import { useMemo } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { SectionHeader } from '@/components/ui'
import { MiniPlaceCard } from './MiniPlaceCard'
import { usePlacesByIds } from '@/hooks/usePlaces'
import { useHomeStrings } from '@/i18n/home'
import { useSavedStore } from '@/store/useSavedStore'
import { space, useThemedStyles, type Theme } from '@/theme'

/** Most saved places shown on home; "All" opens the full list. */
export const SAVED_LIMIT = 10

/**
 * For returning users: the places saved on this device as a row of small
 * cards. Renders nothing when none are saved or while they load.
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
          <MiniPlaceCard key={p.id} place={p} />
        ))}
      </ScrollView>
    </View>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    section: { gap: space.lg },
    strip: { gap: space.sm },
  })
