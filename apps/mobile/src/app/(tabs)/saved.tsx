import { useMemo, useState } from 'react'
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { useTabBarInset } from '@/components/navigation/TabBar'
import {
  AppText,
  ArcRefresh,
  ArcRefreshIndicator,
  EmptyState,
  ErrorState,
  ListSection,
  SaveButton,
  SkeletonRow,
} from '@/components/ui'
import { GroupedItem } from '@/components/places/GroupedItem'
import { OpenNowRow } from '@/components/home/OpenNowRow'
import { useSavedStrings } from '@/i18n/saved'
import { placesCount } from '@/lib/plurals'
import { usePlacesByIds } from '@/hooks/usePlaces'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { useSavedStore } from '@/store/useSavedStore'
import { space, useThemedStyles, type Theme } from '@/theme'

/** Places saved on this device (device-local until mobile accounts exist). */
export default function SavedScreen() {
  const styles = useThemedStyles(makeStyles)
  const s = useSavedStrings()
  const router = useRouter()
  // Select the stored object (stable reference); a fresh Object.keys() array
  // from the selector would re-render forever under zustand 5.
  const saved = useSavedStore((s) => s.saved)
  const savedIds = useMemo(() => Object.keys(saved), [saved])
  const { places, isLoading, isError, refetch } = usePlacesByIds(savedIds)
  const save = useSavePlace()
  const tabInset = useTabBarInset()
  const { width } = useWindowDimensions()
  const margin = width >= 360 ? space.xl : space.lg
  const [refreshing, setRefreshing] = useState(false)
  const refresh = async () => {
    setRefreshing(true)
    try {
      await refetch()
    } finally {
      setRefreshing(false)
    }
  }
  const loaded = savedIds.length > 0 && !isError && !(isLoading && places.length === 0)

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <AppText variant="display" accessibilityRole="header" style={styles.title}>
          {s.title}
        </AppText>
        {loaded && places.length > 0 ? (
          <AppText variant="heading" color="brandText">
            {placesCount(places.length)}
          </AppText>
        ) : null}
      </View>
      <View style={styles.hairline} />
    </View>
  )

  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        {savedIds.length === 0 ? (
          <View style={[styles.pad, { paddingHorizontal: margin }]}>
            {header}
            <EmptyState
              title={s.emptyTitle}
              helper={s.emptyHelper}
              icon="bookmark-outline"
              action={{ label: s.emptyAction, onPress: () => router.push('/search') }}
            />
          </View>
        ) : isLoading && places.length === 0 ? (
          <View testID="saved-skeleton" style={[styles.pad, { paddingHorizontal: margin }]}>
            {header}
            <ListSection>
              <SkeletonRow />
              <SkeletonRow />
              <SkeletonRow />
            </ListSection>
          </View>
        ) : isError ? (
          <View style={[styles.pad, { paddingHorizontal: margin }]}>
            {header}
            <ErrorState onRetry={refetch} />
          </View>
        ) : (
          <View style={styles.flex}>
          <FlatList
            data={places}
            keyExtractor={(p) => p.id}
            ListHeaderComponent={header}
            refreshControl={<ArcRefresh refreshing={refreshing} onRefresh={refresh} />}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.list,
              { paddingHorizontal: margin, paddingBottom: tabInset },
            ]}
            renderItem={({ item, index }) => (
              <GroupedItem index={index} count={places.length}>
                <OpenNowRow
                  place={item}
                  trailing={
                    <SaveButton
                      saved
                      onToggle={() => save.mutate({ id: item.id, on: false })}
                      accessibilityLabel={s.removeSaved}
                    />
                  }
                />
              </GroupedItem>
            )}
          />
          <ArcRefreshIndicator refreshing={refreshing} />
          </View>
        )}
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    flex: { flex: 1 },
    pad: { gap: space.lg },
    header: { gap: space.md, paddingTop: space.md, paddingBottom: space.lg },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
    },
    title: { flexShrink: 1 },
    hairline: { height: 1, backgroundColor: t.colors.hairline },
    list: {},
  })
