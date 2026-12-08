import { useMemo } from 'react'
import { FlatList, Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { ScreenTitle } from '@/components/navigation/ScreenTitle'
import {
  EmptyState,
  ErrorState,
  ListSection,
  SkeletonRow,
} from '@/components/ui'
import { GroupedItem } from '@/components/places/GroupedItem'
import { PlaceCard } from '@/components/places/PlaceCard'
import { usePlacesByIds } from '@/hooks/usePlaces'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { useSavedStore } from '@/store/useSavedStore'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Places saved on this device (device-local until mobile accounts exist). */
export default function SavedScreen() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  // Select the stored object (stable reference); a fresh Object.keys() array
  // from the selector would re-render forever under zustand 5.
  const saved = useSavedStore((s) => s.saved)
  const savedIds = useMemo(() => Object.keys(saved), [saved])
  const { places, isLoading, isError, refetch } = usePlacesByIds(savedIds)
  const save = useSavePlace()

  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        <ScreenTitle title="المحفوظات" />

        {savedIds.length === 0 ? (
          <View style={styles.pad}>
            <EmptyState
              title="لسه محفظتش أماكن."
              helper="اضغط على علامة الحفظ في أي مكان علشان تلاقيه هنا."
              icon="bookmark-outline"
              action={{ label: 'دوّر على مكان', onPress: () => router.push('/search') }}
            />
          </View>
        ) : isLoading && places.length === 0 ? (
          <View testID="saved-skeleton" style={styles.pad}>
            <ListSection>
              <SkeletonRow />
              <SkeletonRow />
              <SkeletonRow />
            </ListSection>
          </View>
        ) : isError ? (
          <View style={styles.pad}>
            <ErrorState onRetry={refetch} />
          </View>
        ) : (
          <FlatList
            data={places}
            keyExtractor={(p) => p.id}
            contentContainerStyle={styles.list}
            renderItem={({ item, index }) => (
              <GroupedItem index={index} count={places.length}>
                <PlaceCard
                  place={item}
                  trailing={
                    <Pressable
                      onPress={() => save.mutate({ id: item.id, on: false })}
                      style={styles.remove}
                      accessibilityRole="button"
                      accessibilityLabel="إزالة من المحفوظات"
                    >
                      <Ionicons name="bookmark" size={22} color={colors.brandText} />
                    </Pressable>
                  }
                />
              </GroupedItem>
            )}
          />
        )}
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    pad: { paddingHorizontal: space.lg },
    list: {
      paddingHorizontal: space.lg,
      paddingBottom: space.xxl,
    },
    remove: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
