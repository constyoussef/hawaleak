import { Text, StyleSheet, TouchableOpacity } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Glass, GlassGroup } from '@/components/glass'
import type { PublicPlace } from '@hawaleak/types'
import { DARK, MEDIA } from '@/theme'
import { useLikePlace, useSavePlace } from '@/hooks/usePlaceActions'
import { useSavedStore } from '@/store/useSavedStore'

interface FloatingActionsOverlayProps {
  place: PublicPlace
  onSharePress?: () => void
  onMapPress?: () => void
}

/**
 * Vertical action rail over media. Like/save state is device-local
 * (useSavedStore) and the counts come from the API. Laid out by the
 * parent's footer row.
 */
export const FloatingActionsOverlay: React.FC<FloatingActionsOverlayProps> = ({
  place,
  onSharePress,
  onMapPress,
}) => {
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
      onPress: () => like.mutate({ id: place.id, on: !isLiked }),
    },
    {
      key: 'save',
      icon: isSaved ? 'bookmark' : 'bookmark-outline',
      color: isSaved ? DARK.colors.accent : MEDIA.ink,
      label: String(place.saveCount),
      onPress: () => save.mutate({ id: place.id, on: !isSaved }),
    },
    { key: 'share', icon: 'share-social-outline', color: MEDIA.ink, label: 'مشاركة', onPress: onSharePress },
    { key: 'map', icon: 'map-outline', color: MEDIA.ink, label: 'الخريطة', onPress: onMapPress },
  ] as const

  return (
    <GlassGroup spacing={16} style={styles.container}>
      {actions.map((a) => (
        <TouchableOpacity key={a.key} style={styles.actionBtn} onPress={a.onPress} activeOpacity={0.8}>
          <Glass level="thin" interactive forceScheme="dark" radius={24} style={styles.circle}>
            <Ionicons name={a.icon} size={26} color={a.color} />
          </Glass>
          <Text style={styles.actionLabel}>{a.label}</Text>
        </TouchableOpacity>
      ))}
    </GlassGroup>
  )
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: 14,
  },
  actionBtn: {
    alignItems: 'center',
    gap: 4,
  },
  circle: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    color: MEDIA.ink,
    fontSize: 11,
    fontWeight: '600',
    textShadowColor: MEDIA.textShadow,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
})
