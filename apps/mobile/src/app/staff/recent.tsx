import { FlatList, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { AppText, EmptyState, ErrorState } from '@/components/ui'
import { GroupedItem } from '@/components/places/GroupedItem'
import { PlaceCard } from '@/components/places/PlaceCard'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useMyPlaces } from '@/hooks/useStaffPlaces'
import { space } from '@/theme'

/** What I added this week — tap to fix a mistake. */
export default function RecentEntriesScreen() {
  const router = useRouter()
  const { data = [], isLoading, isError, refetch, isRefetching } = useMyPlaces()

  if (isLoading) return <ScreenSkeleton />
  if (isError)
    return (
      <View style={styles.list}>
        <ErrorState onRetry={refetch} />
      </View>
    )

  return (
    <FlatList
      data={data}
      keyExtractor={(p) => p.id}
      contentContainerStyle={styles.list}
      onRefresh={refetch}
      refreshing={isRefetching}
      ListHeaderComponent={
        data.length > 0 ? (
          <AppText variant="caption" color="ink2" style={styles.count}>
            {data.length} مكان في آخر 7 أيام
          </AppText>
        ) : null
      }
      ListEmptyComponent={
        <EmptyState
          title="لسه مضفتش أماكن الأسبوع ده."
          icon="add-circle-outline"
          action={{ label: 'ضيف مكان', onPress: () => router.push('/staff/add') }}
        />
      }
      renderItem={({ item, index }) => (
        <GroupedItem index={index} count={data.length}>
          <PlaceCard place={item} onPress={() => router.push(`/staff/edit/${item.id}`)} />
        </GroupedItem>
      )}
    />
  )
}

const styles = StyleSheet.create({
  list: { padding: space.lg, paddingBottom: space.xxxl },
  count: { paddingBottom: space.sm },
})
