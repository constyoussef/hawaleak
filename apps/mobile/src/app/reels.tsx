import { useRef, useState } from 'react'
import { ActivityIndicator, Dimensions, FlatList, StyleSheet, View, type ViewToken } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Button, Text } from '@/components/ui'
import { MediaStatusBar } from '@/components/layout/MediaStatusBar'
import { ReelItem } from '@/components/reels/ReelItem'
import { useReels } from '@/hooks/useReels'
import { useReelsStrings } from '@/i18n/reels'
import { MEDIA, ThemeProvider, space, useTheme, useThemedStyles, type Theme } from '@/theme'

const { height: SCREEN_HEIGHT } = Dimensions.get('window')

/** Reels are always dark media, in both themes. */
export default function ReelsScreen() {
  return (
    <ThemeProvider scheme="dark">
      <MediaStatusBar />
      <ReelsFeed />
    </ThemeProvider>
  )
}

function ReelsFeed() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const t = useReelsStrings()
  const { data, fetchNextPage, hasNextPage, isLoading, isError, refetch } = useReels()
  const [activeIndex, setActiveIndex] = useState(0)
  const reels = data?.pages.flatMap((page) => page.items) ?? []

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    if (viewableItems.length > 0 && viewableItems[0].index !== null) {
      setActiveIndex(viewableItems[0].index)
    }
  }).current
  const viewConfigRef = useRef({ viewAreaCoveragePercentThreshold: 50 }).current

  if (isLoading && reels.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.ink2} accessibilityLabel={t.loadingA11y} />
      </View>
    )
  }

  // Offline or empty: say so — never fill the feed with invented reels.
  if (isError || reels.length === 0) {
    return (
      <View style={styles.center}>
        <Ionicons
          name={isError ? 'cloud-offline-outline' : 'film-outline'}
          size={32}
          color={MEDIA.ink2}
        />
        <Text variant="callout" color="ink2">
          {isError ? t.loadError : t.noReelsYet}
        </Text>
        {isError ? (
          <Button label={t.retry} variant="secondary" icon="refresh" onPress={() => refetch()} />
        ) : null}
      </View>
    )
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={reels}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <ReelItem item={item} isActive={index === activeIndex} height={SCREEN_HEIGHT} />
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

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.md,
      padding: space.lg,
      backgroundColor: t.colors.canvas,
    },
  })
