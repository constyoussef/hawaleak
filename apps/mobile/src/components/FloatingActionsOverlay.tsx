import { useState } from 'react'
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native'
import { Ionicons } from '@expo/vector-icons'

interface FloatingActionsOverlayProps {
  initialLikeCount?: number
  initialSaveCount?: number
  onLikePress?: () => void
  onSavePress?: () => void
  onSharePress?: () => void
  onMapPress?: () => void
}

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

  return (
    <View style={styles.container}>
      {/* Like Action */}
      <TouchableOpacity
        style={styles.actionBtn}
        onPress={handleLike}
        activeOpacity={0.8}
      >
        <Ionicons
          name={isLiked ? 'heart' : 'heart-outline'}
          size={28}
          color={isLiked ? '#FF5A5F' : '#FFFFFF'}
        />
        <Text style={styles.actionLabel}>{likes}</Text>
      </TouchableOpacity>

      {/* Save Action */}
      <TouchableOpacity
        style={styles.actionBtn}
        onPress={handleSave}
        activeOpacity={0.8}
      >
        <Ionicons
          name={isSaved ? 'bookmark' : 'bookmark-outline'}
          size={28}
          color={isSaved ? '#FFB3AE' : '#FFFFFF'}
        />
        <Text style={styles.actionLabel}>{saves}</Text>
      </TouchableOpacity>

      {/* Share Action */}
      <TouchableOpacity
        style={styles.actionBtn}
        onPress={onSharePress}
        activeOpacity={0.8}
      >
        <Ionicons name="share-social-outline" size={28} color="#FFFFFF" />
        <Text style={styles.actionLabel}>مشاركة</Text>
      </TouchableOpacity>

      {/* Map Action */}
      <TouchableOpacity
        style={styles.actionBtn}
        onPress={onMapPress}
        activeOpacity={0.8}
      >
        <Ionicons name="map-outline" size={28} color="#FFFFFF" />
        <Text style={styles.actionLabel}>الخريطة</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16, // Moved to the LEFT side as requested
    bottom: 180, // Elevated above bottom navigation bar
    alignItems: 'center',
    gap: 16,
    zIndex: 30,
  },
  actionBtn: {
    alignItems: 'center',
    gap: 4,
  },
  actionLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
})
