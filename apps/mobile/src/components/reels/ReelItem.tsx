import React, { useState, useEffect } from 'react'
import {
  StyleSheet,
  View,
  ImageBackground,
  Dimensions,
  Share,
  Alert,
  TouchableWithoutFeedback,
  TouchableOpacity,
} from 'react-native'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useVideoPlayer, VideoView } from 'expo-video'
import { PlaceHeader } from '@/components/PlaceHeader'
import { FloatingActionsOverlay } from '@/components/FloatingActionsOverlay'
import { PlaceInfoOverlay } from '@/components/PlaceInfoOverlay'
import { PlacePrimaryCTA } from '@/components/PlacePrimaryCTA'
import { ReelItemData } from '@/hooks/useReels'
import { DARK, MEDIA } from '@/theme'

interface ReelItemProps {
  item: ReelItemData
  isActive: boolean
  height: number
}

export const ReelItem: React.FC<ReelItemProps> = ({ item, isActive, height }) => {
  const router = useRouter()
  const [showHeartAnim, setShowHeartAnim] = useState(false)
  const [lastTap, setLastTap] = useState<number>(0)
  const [isMuted, setIsMuted] = useState(true)

  // Always create the video player - use videoUrl if available, otherwise empty string
  const player = useVideoPlayer(item.videoUrl || '', (p) => {
    p.loop = true
    p.muted = true
  })

  // Control play/pause based on active state
  useEffect(() => {
    if (!item.videoUrl || !player) return
    player.muted = isMuted
    if (isActive) {
      player.play()
    } else {
      player.pause()
    }
  }, [isActive, isMuted, item.videoUrl, player])

  const toggleMute = () => {
    if (player) {
      player.muted = !isMuted
      setIsMuted(!isMuted)
    }
  }

  const handleDoubleTap = () => {
    const now = Date.now()
    if (now - lastTap < 300) {
      setShowHeartAnim(true)
      setTimeout(() => setShowHeartAnim(false), 800)
    }
    setLastTap(now)
  }

  const handleShare = async () => {
    try {
      await Share.share({
        message: `تفقد مكان ${item.name} على تطبيق حواليك: حالة الزحام [${item.crowdStatus}]`,
      })
    } catch (e) {
      console.warn('Share error', e)
    }
  }

  const handleGoNow = () => {
    Alert.alert('الاتجاهات', `جاري فتح الاتجاهات إلى ${item.name}`)
  }

  const handleInfoPress = () => {
    Alert.alert(
      'معلومات المكان',
      `${item.name}\n${item.distanceText} - تقييم ${item.rating}`,
    )
  }

  const handleMapPress = () => {
    router.push('/(tabs)/map')
  }

  const hasVideo = Boolean(item.videoUrl)

  return (
    <TouchableWithoutFeedback onPress={handleDoubleTap}>
      <View style={[styles.container, { height }]}>
        {/* Video Background (always rendered when videoUrl exists) */}
        {hasVideo && (
          <VideoView
            style={styles.mediaContainer}
            player={player}
            nativeControls={false}
            contentFit="cover"
          />
        )}

        {/* Photo Background fallback (only when no video) */}
        {!hasVideo && (
          <ImageBackground
            source={{ uri: item.coverImage }}
            style={styles.mediaContainer}
            resizeMode="cover"
          />
        )}

        {/* Veil + always-dark media chrome */}
        <View style={styles.veil}>
          {/* Native safe area: the bottom inset includes the glass tab bar. */}
          <ScreenSafeArea bottom style={styles.safeArea}>
            {/* Top Bar Header with integrated Sound Toggle & Notification Bell */}
            <PlaceHeader
              hasVideo={hasVideo}
              isMuted={isMuted}
              onSoundToggle={toggleMute}
            />

            {/* Floating Heart animation on double tap */}
            {showHeartAnim && (
              <View style={styles.heartOverlay}>
                <Ionicons name="heart" size={100} color={MEDIA.heart} />
              </View>
            )}

            <View style={styles.footer}>
              <View style={styles.footerRow}>
                {/* Place Information (right in RTL) */}
                <PlaceInfoOverlay
                  title={item.nameAr || item.name}
                  crowdStatus={item.crowdStatus}
                  rating={item.rating}
                  distanceText={item.distanceText}
                  tags={item.tags}
                />

                {/* Floating Action Rail (left in RTL) */}
                <FloatingActionsOverlay
                  initialLikeCount={item.likeCount}
                  initialSaveCount={item.saveCount}
                  onSharePress={handleShare}
                  onMapPress={handleMapPress}
                />
              </View>

              {/* Primary Bottom Action Bar */}
              <PlacePrimaryCTA
                onGoNow={handleGoNow}
                onInfoPress={handleInfoPress}
              />
            </View>
          </ScreenSafeArea>
        </View>
      </View>
    </TouchableWithoutFeedback>
  )
}

const styles = StyleSheet.create({
  container: {
    width: Dimensions.get('window').width,
    backgroundColor: DARK.colors.canvas,
  },
  mediaContainer: {
    ...StyleSheet.absoluteFill,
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
    flexDirection: 'row', // System RTL: info right, action rail left
    alignItems: 'flex-end',
    gap: 12,
  },
  heartOverlay: {
    position: 'absolute',
    top: '40%',
    left: '38%',
    zIndex: 50,
  },
})
