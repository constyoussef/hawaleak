import { StyleSheet, ScrollView, StatusBar, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { HeaderBar } from '@/components/HeaderBar'
import { SearchBar } from '@/components/SearchBar'
import { CategorySelector } from '@/components/CategorySelector'
import { PlaceStories } from '@/components/PlaceStories'
import { TrendingSection } from '@/components/TrendingSection'
import { BentoFeed } from '@/components/BentoFeed'
import { FloatingLocationButton } from '@/components/FloatingLocationButton'

export default function DiscoverHomeScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#0D0E15" />
      <HeaderBar />

      <View style={styles.container}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Search Bar */}
          <SearchBar />

          {/* Horizontal Category Selector */}
          <CategorySelector />

          {/* Facebook-style Stories Section ("اكتشف الأفضل حولك") */}
          <PlaceStories />

          {/* Trending Carousel */}
          <TrendingSection />

          {/* Bento Grid Discovery Feed */}
          <BentoFeed />
        </ScrollView>

        {/* Floating Location Action Button */}
        <FloatingLocationButton />
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0D0E15',
  },
  container: {
    flex: 1,
    position: 'relative',
  },
  scrollContent: {
    paddingBottom: 40,
  },
})
