import { StyleSheet, View, ImageBackground } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { PlaceHeader } from '@/components/PlaceHeader'
import { FloatingActionsOverlay } from '@/components/FloatingActionsOverlay'
import { PlaceInfoOverlay } from '@/components/PlaceInfoOverlay'
import { PlacePrimaryCTA } from '@/components/PlacePrimaryCTA'
import { DARK, MEDIA, useMediaStatusBar } from '@/theme'

/** Full-bleed photo screen — always dark media chrome, whatever the theme. */
export default function PlaceDetailScreen() {
  useMediaStatusBar()

  return (
    <View style={styles.container}>
      <ImageBackground
        source={{
          uri: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80',
        }}
        style={styles.backgroundImage}
        resizeMode="cover"
      >
        <View style={styles.veil}>
          <SafeAreaView style={styles.safeArea}>
            <PlaceHeader showBack />

            <View style={styles.footer}>
              <View style={styles.footerRow}>
                {/* Place Title, Category Tags & Ratings (right in RTL) */}
                <PlaceInfoOverlay />
                {/* Like, Save, Share, Map (left in RTL) */}
                <FloatingActionsOverlay />
              </View>

              {/* Primary Action Bar (Go Now CTA) */}
              <PlacePrimaryCTA />
            </View>
          </SafeAreaView>
        </View>
      </ImageBackground>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DARK.colors.canvas,
  },
  backgroundImage: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  veil: {
    flex: 1,
    backgroundColor: MEDIA.veil,
  },
  safeArea: {
    flex: 1,
    justifyContent: 'space-between',
  },
  footer: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 16,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
  },
})
