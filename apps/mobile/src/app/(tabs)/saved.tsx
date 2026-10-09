import { useMemo } from 'react'
import { FlatList, StyleSheet, Text, TouchableOpacity } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { Header } from '@/components/Header'
import { WashBackground } from '@/components/glass'
import { PlaceCard } from '@/components/places/PlaceCard'
import { EmptyState, ErrorState, LoadingState } from '@/components/states/ListStates'
import { usePlacesByIds } from '@/hooks/usePlaces'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { useSavedStore } from '@/store/useSavedStore'
import { useTheme, useThemedStyles, type Theme } from '@/theme'

/** Places saved on this device (device-local until mobile accounts exist). */
export default function SavedScreen() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  // Select the stored object (stable reference); a fresh Object.keys() array
  // from the selector would re-render forever under zustand 5.
  const saved = useSavedStore((s) => s.saved)
  const savedIds = useMemo(() => Object.keys(saved), [saved])
  const { places, isLoading, isError, refetch } = usePlacesByIds(savedIds)
  const save = useSavePlace()

  return (
    <WashBackground>
      <ScreenSafeArea style={styles.container}>
        <Header />
        <Text style={styles.title}>المحفوظات</Text>

        {savedIds.length === 0 ? (
          <EmptyState message="لسه محفظتش أماكن. اضغط على علامة الحفظ في أي مكان." icon="bookmark-outline" />
        ) : isLoading && places.length === 0 ? (
          <LoadingState />
        ) : isError ? (
          <ErrorState onRetry={refetch} />
        ) : (
          <FlatList
            data={places}
            keyExtractor={(p) => p.id}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <PlaceCard
                place={item}
                trailing={
                  <TouchableOpacity
                    onPress={() => save.mutate({ id: item.id, on: false })}
                    hitSlop={10}
                    accessibilityLabel="إزالة من المحفوظات"
                  >
                    <Ionicons name="bookmark" size={22} color={colors.accent} />
                  </TouchableOpacity>
                }
              />
            )}
          />
        )}
      </ScreenSafeArea>
    </WashBackground>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    title: {
      color: t.colors.ink,
      fontSize: 22,
      fontWeight: '800',
      paddingHorizontal: 20,
      marginBottom: 12,
    },
    list: {
      paddingHorizontal: 16,
      paddingBottom: 120,
      gap: 10,
    },
  })
