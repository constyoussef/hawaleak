import React, { useState, useEffect } from 'react'
import {
  StyleSheet,
  View,
  ImageBackground,
  Dimensions,
  Share,
  Pressable,
} from 'react-native'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useVideoPlayer, VideoView } from 'expo-video'
import { FloatingActionsOverlay } from './FloatingActionsOverlay'
import { PlaceInfoOverlay } from './PlaceInfoOverlay'
import { ReelHeader } from './ReelHeader'
import { ReelPrimaryCTA } from './ReelPrimaryCTA'
import type { PublicPlace } from '@hawaleak/types'
import { crowdLabel, displayName } from '@/lib/format'
import { openDirections } from '@/lib/directions'
import { useReelsStrings } from '@/i18n/reels'
import { DARK, MEDIA, space } from '@/theme'

interface ReelItemProps {
  item: PublicPlace
  isActive: boolean
  height: number
}

export const ReelItem: React.FC<ReelItemProps> = ({
  item,
  isActive,
  height,
}) => {
  const router = useRouter()
  const t = useReelsStrings()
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
        message: t.shareMessage({
          name: displayName(item),
          crowd: crowdLabel(item.crowdStatus),
        }),
      })
    } catch (e) {
      console.warn('Share error', e)
    }
  }

  const handleGoNow = () => openDirections(item)

  const handleInfoPress = () => {
    router.push(`/place/${item.id}`)
  }

  const handleMapPress = () => {
    router.push('/map')
  }

  const hasVideo = Boolean(item.videoUrl)

  return (
    <Pressable onPress={handleDoubleTap} accessible={false}>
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
            source={item.coverImage ? { uri: item.coverImage } : undefined}
            style={styles.mediaContainer}
            resizeMode="cover"
          />
        )}

        {/* Veil + always-dark media chrome */}
        <View style={styles.veil}>
          {/* Native safe area: keeps the footer clear of the home indicator. */}
          <ScreenSafeArea bottom style={styles.safeArea}>
            {/* Top Bar Header with integrated Sound Toggle & Notification Bell */}
            <ReelHeader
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
                <PlaceInfoOverlay place={item} />

                {/* Floating Action Rail (left in RTL) */}
                <FloatingActionsOverlay
                  place={item}
                  onSharePress={handleShare}
                  onMapPress={handleMapPress}
                />
              </View>

              {/* Primary Bottom Action Bar */}
              <ReelPrimaryCTA
                onGoNow={handleGoNow}
                onInfoPress={handleInfoPress}
              />
            </View>
          </ScreenSafeArea>
        </View>
      </View>
    </Pressable>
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
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    gap: space.lg,
  },
  footerRow: {
    flexDirection: 'row', // System RTL: info right, action rail left
    alignItems: 'flex-end',
    gap: space.md,
  },
  heartOverlay: {
    position: 'absolute',
    top: '40%',
    start: '38%',
    zIndex: 50,
  },
})
