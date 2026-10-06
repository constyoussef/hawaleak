import { useState } from 'react'
import { Text, StyleSheet, TouchableOpacity } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Glass, GlassGroup } from '@/components/glass'
import { DARK, MEDIA } from '@/theme'

interface FloatingActionsOverlayProps {
  initialLikeCount?: number
  initialSaveCount?: number
  onLikePress?: () => void
  onSavePress?: () => void
  onSharePress?: () => void
  onMapPress?: () => void
}

/** Vertical action rail over media. Laid out by the parent's footer row. */
export const FloatingActionsOverlay: React.FC<FloatingActionsOverlayProps> = ({
  initialLikeCount = 342,
  initialSaveCount = 128,
  onLikePress,
  onSavePress,
  onSharePress,
  onMapPress,
}) => {
  const [isLiked, setIsLiked] = useState(false)
  const [isSaved, setIsSaved] = useState(false)
  const [likes, setLikes] = useState(initialLikeCount)
  const [saves, setSaves] = useState(initialSaveCount)

  const handleLike = () => {
    setIsLiked(!isLiked)
    setLikes((prev) => (isLiked ? prev - 1 : prev + 1))
    onLikePress?.()
  }

  const handleSave = () => {
    setIsSaved(!isSaved)
    setSaves((prev) => (isSaved ? prev - 1 : prev + 1))
    onSavePress?.()
  }

  const actions = [
    {
      key: 'like',
      icon: isLiked ? 'heart' : 'heart-outline',
      color: isLiked ? MEDIA.heart : MEDIA.ink,
      label: String(likes),
      onPress: handleLike,
    },
    {
      key: 'save',
      icon: isSaved ? 'bookmark' : 'bookmark-outline',
      color: isSaved ? DARK.colors.accent : MEDIA.ink,
      label: String(saves),
      onPress: handleSave,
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
