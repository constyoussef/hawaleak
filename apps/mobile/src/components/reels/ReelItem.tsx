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
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useVideoPlayer, VideoView } from 'expo-video'
import { PlaceHeader } from '@/components/PlaceHeader'
import { FloatingActionsOverlay } from '@/components/FloatingActionsOverlay'
import { PlaceInfoOverlay } from '@/components/PlaceInfoOverlay'
import { PlacePrimaryCTA } from '@/components/PlacePrimaryCTA'
import { ReelItemData } from '@/hooks/useReels'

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

        {/* Linear Gradient & Overlays */}
        <View style={styles.gradientOverlay}>
          <SafeAreaView style={styles.safeArea}>
            {/* Top Bar Header */}
            <PlaceHeader />

            {/* Sound Mute/Unmute Toggle for Videos */}
            {hasVideo && (
              <TouchableOpacity style={styles.soundBtn} onPress={toggleMute} activeOpacity={0.7}>
                <Ionicons
                  name={isMuted ? 'volume-mute-outline' : 'volume-high-outline'}
                  size={20}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
            )}

            {/* Floating Heart animation on double tap */}
            {showHeartAnim && (
              <View style={styles.heartOverlay}>
                <Ionicons name="heart" size={100} color="#FF5A5F" />
              </View>
            )}

            {/* Floating Action Buttons */}
            <FloatingActionsOverlay
              initialLikeCount={item.likeCount}
              initialSaveCount={item.saveCount}
              onSharePress={handleShare}
              onMapPress={handleMapPress}
            />

            {/* Place Information Overlay */}
            <PlaceInfoOverlay
              title={item.nameAr || item.name}
              crowdStatus={item.crowdStatus}
              rating={item.rating}
              distanceText={item.distanceText}
              tags={item.tags}
            />

            {/* Primary Bottom Action Bar */}
            <PlacePrimaryCTA
              onGoNow={handleGoNow}
              onInfoPress={handleInfoPress}
            />
          </SafeAreaView>
        </View>
      </View>
    </TouchableWithoutFeedback>
  )
}

const styles = StyleSheet.create({
  container: {
    width: Dimensions.get('window').width,
    backgroundColor: '#0D0E15',
  },
  mediaContainer: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  gradientOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13, 14, 21, 0.35)',
  },
  safeArea: {
    flex: 1,
  },
  soundBtn: {
    position: 'absolute',
    top: 70,
    left: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 40,
  },
  heartOverlay: {
    position: 'absolute',
    top: '40%',
    left: '38%',
    zIndex: 50,
  },
})
