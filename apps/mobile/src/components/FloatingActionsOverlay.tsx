import { Text, StyleSheet, View } from 'react-native'
import { IconButton } from '@/components/ui'
import type { PublicPlace } from '@hawaleak/types'
import { DARK, FONT, MEDIA, space } from '@/theme'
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
      a11y: 'إعجاب',
      onPress: () => like.mutate({ id: place.id, on: !isLiked }),
    },
    {
      key: 'save',
      icon: isSaved ? 'bookmark' : 'bookmark-outline',
      color: isSaved ? DARK.colors.accent : MEDIA.ink,
      label: String(place.saveCount),
      a11y: 'حفظ',
      onPress: () => save.mutate({ id: place.id, on: !isSaved }),
    },
    {
      key: 'share',
      icon: 'share-social-outline',
      color: MEDIA.ink,
      label: 'مشاركة',
      a11y: 'مشاركة',
      onPress: onSharePress,
    },
    {
      key: 'map',
      icon: 'map-outline',
      color: MEDIA.ink,
      label: 'الخريطة',
      a11y: 'الخريطة',
      onPress: onMapPress,
    },
  ] as const

  return (
    <View style={styles.container}>
      {actions.map((a) => (
        <View key={a.key} style={styles.actionBtn}>
          <IconButton
            variant="media"
            icon={a.icon}
            size={48}
            iconSize={26}
            color={a.color}
            accessibilityLabel={a.a11y}
            onPress={a.onPress}
          />
          <Text style={styles.actionLabel}>{a.label}</Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: space.md + 2,
  },
  actionBtn: {
    alignItems: 'center',
    gap: space.xs,
  },
  actionLabel: {
    color: MEDIA.ink,
    fontFamily: FONT.semibold,
    writingDirection: 'rtl',
    fontSize: 11,
    textShadowColor: MEDIA.textShadow,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
})
