import React from "react"
import {
  StyleSheet,
  View,
  ImageBackground,
  StatusBar,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { PlaceHeader } from "../../src/components/PlaceHeader"
import { FloatingActionsOverlay } from "../../src/components/FloatingActionsOverlay"
import { PlaceInfoOverlay } from "../../src/components/PlaceInfoOverlay"
import { PlacePrimaryCTA } from "../../src/components/PlacePrimaryCTA"

export default function ReelsScreen() {
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      {/* Full-bleed Immersive Experience Photo Background */}
      <ImageBackground
        source={{
          uri: "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80",
        }}
        style={styles.backgroundImage}
        resizeMode="cover"
      >
        {/* Dark Linear Gradient Overlay */}
        <View style={styles.gradientOverlay}>
          <SafeAreaView style={styles.safeArea}>
            {/* Top Bar Header */}
            <PlaceHeader />

            {/* Right Side Floating Action Buttons (Like, Save, Share, Map) */}
            <FloatingActionsOverlay />

            {/* Place Details (Tags, Title, Rating & Distance) */}
            <PlaceInfoOverlay />

            {/* Bottom Primary Action Bar (Go Now CTA) */}
            <PlacePrimaryCTA />
          </SafeAreaView>
        </View>
      </ImageBackground>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0D0E15",
  },
  backgroundImage: {
    flex: 1,
    width: "100%",
    height: "100%",
  },
  gradientOverlay: {
    flex: 1,
    backgroundColor: "rgba(13, 14, 21, 0.45)",
  },
  safeArea: {
    flex: 1,
  },
})
