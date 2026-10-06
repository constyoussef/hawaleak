import { ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { HeaderBar } from '@/components/HeaderBar'
import { SearchBar } from '@/components/SearchBar'
import { CategorySelector } from '@/components/CategorySelector'
import { PlaceStories } from '@/components/PlaceStories'
import { TrendingSection } from '@/components/TrendingSection'
import { BentoFeed } from '@/components/BentoFeed'
import { FloatingLocationButton } from '@/components/FloatingLocationButton'
import { WashBackground } from '@/components/glass'
import { BottomOverlay } from '@/components/layout/BottomOverlay'

export default function DiscoverHomeScreen() {
  return (
    <WashBackground>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <HeaderBar />

        <View style={{ flex: 1 }}>
          {/* Content scrolls under the glass tab bar; iOS insets it automatically. */}
          <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ paddingBottom: 96 }}
            showsVerticalScrollIndicator={false}
          >
            <SearchBar />
            <CategorySelector />
            {/* Facebook-style Stories Section ("اكتشف الأفضل حولك") */}
            <PlaceStories />
            <TrendingSection />
            <BentoFeed />
          </ScrollView>

          <BottomOverlay>
            <FloatingLocationButton />
          </BottomOverlay>
        </View>
      </SafeAreaView>
    </WashBackground>
  )
}
