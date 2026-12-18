import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ListRow } from '@/components/ui'
import { OpenNowRow } from '@/components/home/OpenNowRow'
import { usePlacesByIds } from '@/hooks/usePlaces'
import { useSavedStrings } from '@/i18n/saved'
import { useSavedStore } from '@/store/useSavedStore'
import { RowIcon } from './RowIcon'
import { ProfileGroup } from './ProfileGroup'
import { NavRow } from './NavRow'
import { space } from '@/theme'

const PREVIEW = 3

/**
 * The top of the You tab: up to three saved places and a "See all" row to
 * the full list (`/saved`), or one quiet line when nothing is saved yet.
 */
export function SavedSection() {
  const s = useSavedStrings()
  const router = useRouter()
  // Select the stored object (stable reference); a fresh Object.keys() array
  // from the selector would re-render forever under zustand 5.
  const saved = useSavedStore((st) => st.saved)
  const ids = useMemo(() => Object.keys(saved), [saved])
  // Only the newest few are fetched; the full list lives on /saved.
  const previewIds = useMemo(() => ids.slice(-PREVIEW).reverse(), [ids])
  const { places } = usePlacesByIds(previewIds)

  if (ids.length === 0) {
    return (
      <ProfileGroup title={s.section.title}>
        <ListRow
          leading={<RowIcon name="bookmark-outline" tone="brand" />}
          title={s.section.hint}
        />
      </ProfileGroup>
    )
  }

  return (
    <ProfileGroup title={s.section.title} bare>
      <View style={styles.cards}>
        {places.map((p) => (
          <OpenNowRow key={p.id} place={p} />
        ))}
      </View>
      <ProfileGroup>
        <NavRow
          icon="bookmark-outline"
          title={s.section.seeAll({ n: String(ids.length) })}
          onPress={() => router.push('/saved')}
        />
      </ProfileGroup>
    </ProfileGroup>
  )
}

const styles = StyleSheet.create({ cards: { gap: space.md } })
