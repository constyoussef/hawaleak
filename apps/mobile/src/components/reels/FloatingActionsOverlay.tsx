import { StyleSheet, View } from 'react-native'
import type { PublicPlace } from '@hawaleak/types'
import { IconButton, Text } from '@/components/ui'
import { useLikePlace, useSavePlace } from '@/hooks/usePlaceActions'
import { useSavedStore } from '@/store/useSavedStore'
import { useReelsStrings } from '@/i18n/reels'
import { MEDIA, space, useTheme } from '@/theme'

interface FloatingActionsOverlayProps {
  place: PublicPlace
  onSharePress: () => void
  onMapPress: () => void
}

/**
 * Vertical action rail over a reel. Like/save state is device-local
 * (useSavedStore); the counts come from the API.
 */
export function FloatingActionsOverlay({ place, onSharePress, onMapPress }: FloatingActionsOverlayProps) {
  const { colors } = useTheme()
  const t = useReelsStrings()
  const isLiked = useSavedStore((s) => !!s.liked[place.id])
  const isSaved = useSavedStore((s) => !!s.saved[place.id])
  const like = useLikePlace()
  const save = useSavePlace()

  const actions = [
    {
      key: 'like',
      icon: isLiked ? 'heart' : 'heart-outline',
      color: isLiked ? MEDIA.heart : MEDIA.ink,
      label: String(place.likeCount),
      a11y: isLiked ? t.unlikeA11y : t.likeA11y,
      onPress: () => like.mutate({ id: place.id, on: !isLiked }),
    },
    {
      key: 'save',
      icon: isSaved ? 'bookmark' : 'bookmark-outline',
      color: isSaved ? colors.brand : MEDIA.ink,
      label: String(place.saveCount),
      a11y: isSaved ? t.removeSavedA11y : t.saveA11y,
      onPress: () => save.mutate({ id: place.id, on: !isSaved }),
    },
    {
      key: 'share',
      icon: 'share-social-outline',
      color: MEDIA.ink,
      label: t.shareA11y,
      a11y: t.shareA11y,
      onPress: onSharePress,
    },
    {
      key: 'map',
      icon: 'map-outline',
      color: MEDIA.ink,
      label: t.mapA11y,
      a11y: t.mapA11y,
      onPress: onMapPress,
    },
  ] as const

  return (
    <View style={styles.container}>
      {actions.map((a) => (
        <View key={a.key} style={styles.action}>
          <IconButton
            variant="media"
            icon={a.icon}
            size={48}
            iconSize={24}
            color={a.color}
            accessibilityLabel={a.a11y}
            onPress={a.onPress}
          />
          <Text variant="micro" dense style={styles.label}>
            {a.label}
          </Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: space.md },
  action: { alignItems: 'center', gap: space.xs },
  label: {
    color: MEDIA.ink,
    textShadowColor: MEDIA.textShadow,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
})
