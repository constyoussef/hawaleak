import { useRef, useState } from 'react'
import {
  StyleSheet,
  View,
  FlatList,
  StatusBar,
  Dimensions,
  ViewToken,
  ActivityIndicator,
} from 'react-native'
import { useReels } from '@/hooks/useReels'
import { ReelItem } from '@/components/reels/ReelItem'

const { height: SCREEN_HEIGHT } = Dimensions.get('window')

export default function ReelsScreen() {
  const { data, fetchNextPage, hasNextPage, isLoading } = useReels()
  const [activeIndex, setActiveIndex] = useState(0)

  const reels = data?.pages.flatMap((page) => page.items) || []

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (viewableItems.length > 0 && viewableItems[0].index !== null) {
        setActiveIndex(viewableItems[0].index)
      }
    },
  ).current

  const viewConfigRef = useRef({
    viewAreaCoveragePercentThreshold: 50,
  }).current

  if (isLoading && reels.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar
          barStyle="light-content"
          translucent
          backgroundColor="transparent"
        />
        <ActivityIndicator size="large" color="#FFB3AE" />
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />

      <FlatList
        data={reels}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <ReelItem
            item={item}
            isActive={index === activeIndex}
            height={SCREEN_HEIGHT}
          />
        )}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={SCREEN_HEIGHT}
        snapToAlignment="start"
        decelerationRate="fast"
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewConfigRef}
        onEndReached={() => {
          if (hasNextPage) fetchNextPage()
        }}
        onEndReachedThreshold={0.5}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0E15',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0D0E15',
    justifyContent: 'center',
    alignItems: 'center',
  },
})
