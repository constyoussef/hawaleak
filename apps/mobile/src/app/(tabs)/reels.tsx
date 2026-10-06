import { useRef, useState } from 'react'
import {
  StyleSheet,
  View,
  FlatList,
  Dimensions,
  ViewToken,
  ActivityIndicator,
} from 'react-native'
import { useReels } from '@/hooks/useReels'
import { ReelItem } from '@/components/reels/ReelItem'
import { DARK } from '@/theme'
import { MediaStatusBar } from '@/components/layout/MediaStatusBar'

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
        <MediaStatusBar />
        <ActivityIndicator size="large" color={DARK.colors.accent} />
      </View>
    )
  }

  return (
    <View style={styles.container}>
      {/* Reels are always dark media, in both themes. */}
      <MediaStatusBar />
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
    backgroundColor: DARK.colors.canvas,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: DARK.colors.canvas,
    justifyContent: 'center',
    alignItems: 'center',
  },
})
