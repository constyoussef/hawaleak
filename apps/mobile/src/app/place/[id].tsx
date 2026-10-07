import { ActivityIndicator, ImageBackground, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { PlaceHeader } from '@/components/PlaceHeader'
import { FloatingActionsOverlay } from '@/components/FloatingActionsOverlay'
import { PlaceInfoOverlay } from '@/components/PlaceInfoOverlay'
import { PlacePrimaryCTA } from '@/components/PlacePrimaryCTA'
import { MediaStatusBar } from '@/components/layout/MediaStatusBar'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { usePlace } from '@/hooks/usePlaces'
import { crowdLabel, displayName } from '@/lib/format'
import { openDirections } from '@/lib/directions'
import { DARK, MEDIA } from '@/theme'

/** Full-bleed photo screen — always dark media chrome, whatever the theme. */
export default function PlaceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const { data: place, isLoading, isError, refetch } = usePlace(id)

  if (!place) {
    return (
      <View style={[styles.container, styles.center]}>
        <MediaStatusBar />
        {isLoading ? (
          <ActivityIndicator color={DARK.colors.accent} />
        ) : (
          <>
            <Ionicons name={isError ? 'cloud-offline-outline' : 'help-circle-outline'} size={32} color={MEDIA.ink2} />
            <Text style={styles.message}>{isError ? 'تعذر تحميل المكان' : 'المكان غير موجود'}</Text>
            <TouchableOpacity style={styles.retry} onPress={() => (isError ? refetch() : router.back())}>
              <Text style={styles.retryText}>{isError ? 'إعادة المحاولة' : 'رجوع'}</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    )
  }

  const share = () =>
    Share.share({ message: `تفقد مكان ${displayName(place)} على تطبيق حواليك: ${crowdLabel(place.crowdStatus)}` })

  return (
    <View style={styles.container}>
      <MediaStatusBar />
      <ImageBackground
        source={place.coverImage ? { uri: place.coverImage } : undefined}
        style={styles.backgroundImage}
        resizeMode="cover"
      >
        <View style={styles.veil}>
          <ScreenSafeArea bottom style={styles.safeArea}>
            <PlaceHeader showBack />

            <View style={styles.footer}>
              <View style={styles.footerRow}>
                {/* Place Title, Category Tags & Ratings (right in RTL) */}
                <PlaceInfoOverlay place={place} />
                {/* Like, Save, Share, Map (left in RTL) */}
                <FloatingActionsOverlay place={place} onSharePress={share} onMapPress={() => router.push('/map')} />
              </View>

              {/* Primary Action Bar (Go Now CTA) */}
              <PlacePrimaryCTA onGoNow={() => openDirections(place)} />
            </View>
          </ScreenSafeArea>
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
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  message: {
    color: MEDIA.ink2,
    fontSize: 14,
  },
  retry: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: DARK.colors.brand,
  },
  retryText: {
    color: DARK.colors.onBrand,
    fontSize: 14,
    fontWeight: '700',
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
