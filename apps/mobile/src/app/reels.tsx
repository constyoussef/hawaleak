import { useRef, useState } from 'react'
import {
  StyleSheet,
  View,
  FlatList,
  Dimensions,
  ViewToken,
  ActivityIndicator,
  Text,
  TouchableOpacity,
} from 'react-native'
import { useReels } from '@/hooks/useReels'
import { ReelItem } from '@/components/reels/ReelItem'
import { Ionicons } from '@expo/vector-icons'
import { DARK, FONT, MEDIA } from '@/theme'
import { MediaStatusBar } from '@/components/layout/MediaStatusBar'

const { height: SCREEN_HEIGHT } = Dimensions.get('window')

export default function ReelsScreen() {
  const { data, fetchNextPage, hasNextPage, isLoading, isError, refetch } =
    useReels()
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

  // Offline or empty: say so — never fill the feed with invented reels.
  if (isError || reels.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <MediaStatusBar />
        <Ionicons
          name={isError ? 'cloud-offline-outline' : 'film-outline'}
          size={32}
          color={MEDIA.ink2}
        />
        <Text style={styles.message}>
          {isError ? 'تعذر تحميل الريلز' : 'لا توجد ريلز بعد'}
        </Text>
        {isError && (
          <TouchableOpacity
            style={styles.retry}
            onPress={() => refetch()}
            activeOpacity={0.8}
          >
            <Text style={styles.retryText}>إعادة المحاولة</Text>
          </TouchableOpacity>
        )}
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
  message: {
    color: MEDIA.ink2,
    fontFamily: FONT.regular,
    writingDirection: 'rtl',
    fontSize: 14,
    marginTop: 10,
  },
  retry: {
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: DARK.colors.brand,
  },
  retryText: {
    color: DARK.colors.onBrand,
    fontFamily: FONT.bold,
    writingDirection: 'rtl',
    fontSize: 14,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: DARK.colors.canvas,
    justifyContent: 'center',
    alignItems: 'center',
  },
})
