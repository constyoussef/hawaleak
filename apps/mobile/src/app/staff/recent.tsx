import { FlatList, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { PlaceCard } from '@/components/places/PlaceCard'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/states/ListStates'
import { useMyPlaces } from '@/hooks/useStaffPlaces'
import { FONT, useThemedStyles, type Theme } from '@/theme'

/** What I added this week — tap to fix a mistake. */
export default function RecentEntriesScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { data = [], isLoading, isError, refetch, isRefetching } = useMyPlaces()

  if (isLoading) return <LoadingState />
  if (isError) return <ErrorState onRetry={refetch} />

  return (
    <FlatList
      data={data}
      keyExtractor={(p) => p.id}
      contentContainerStyle={styles.list}
      onRefresh={refetch}
      refreshing={isRefetching}
      ListHeaderComponent={
        <Text style={styles.count}>{data.length} مكان في آخر 7 أيام</Text>
      }
      ListEmptyComponent={
        <EmptyState
          message="لسه مضفتش أماكن الأسبوع ده."
          icon="add-circle-outline"
        />
      }
      renderItem={({ item }) => (
        <View>
          <PlaceCard
            place={item}
            onPress={() => router.push(`/staff/edit/${item.id}`)}
          />
        </View>
      )}
    />
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    list: { padding: 16, gap: 10 },
    count: {
      color: t.colors.ink2,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 13,
      marginBottom: 4,
    },
  })
