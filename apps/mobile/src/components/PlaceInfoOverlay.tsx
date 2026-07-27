import { View, Text, StyleSheet } from 'react-native'
import { Ionicons } from '@expo/vector-icons'

interface PlaceInfoOverlayProps {
  title?: string
  crowdStatus?: 'LOW' | 'MODERATE' | 'HIGH' | string
  rating?: number
  distanceText?: string
  tags?: string[]
}

export const PlaceInfoOverlay: React.FC<PlaceInfoOverlayProps> = ({
  title = 'كافيه سكون',
  crowdStatus = 'LOW',
  rating = 4.9,
  distanceText = 'على بعد 1.2 كم',
  tags = ['كافيه', 'هدوء تام'],
}) => {
  const getStatusText = (status: string) => {
    switch (status) {
      case 'LOW':
        return 'هدوء تام'
      case 'MODERATE':
        return 'مزدحم جزئياً'
      case 'HIGH':
        return 'مزدحم جداً'
      default:
        return status
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'LOW':
        return '#4CAF50'
      case 'MODERATE':
        return '#FF9800'
      case 'HIGH':
        return '#F44336'
      default:
        return '#4CAF50'
    }
  }

  const statusColor = getStatusColor(crowdStatus)
  const statusText = getStatusText(crowdStatus)

  return (
    <View style={styles.container}>
      {/* Category Tags Row (RTL) */}
      <View style={styles.tagsRow}>
        <View
          style={[
            styles.badge,
            {
              backgroundColor: `${statusColor}33`,
              borderColor: `${statusColor}80`,
            },
          ]}
        >
          <View style={[styles.greenDot, { backgroundColor: statusColor }]} />
          <Text style={[styles.greenBadgeText, { color: statusColor }]}>
            {statusText}
          </Text>
        </View>

        {tags.map((tag, idx) => (
          <View key={idx} style={[styles.badge, styles.glassBadge]}>
            <Text style={styles.glassBadgeText}>{tag}</Text>
          </View>
        ))}
      </View>

      {/* Place Title */}
      <Text style={styles.title}>{title}</Text>

      {/* Rating & Distance Meta Info Row */}
      <View style={styles.metaRow}>
        <View style={styles.ratingBox}>
          <Ionicons name="star" size={16} color="#FFC107" />
          <Text style={styles.ratingText}>{rating}</Text>
        </View>

        <Text style={styles.separator}>|</Text>

        <View style={styles.distanceBox}>
          <Ionicons name="location-outline" size={16} color="#9CA3AF" />
          <Text style={styles.distanceText}>{distanceText}</Text>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 170, // Positioned above the CTA button and tab bar
    right: 16, // RTL Right side alignment
    left: 85, // Leave room for left floating actions
    alignItems: 'flex-end',
    gap: 8,
    zIndex: 25,
  },
  tagsRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
  },
  greenBadge: {
    backgroundColor: 'rgba(76, 175, 80, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(76, 175, 80, 0.5)',
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4CAF50',
  },
  greenBadgeText: {
    color: '#4CAF50',
    fontSize: 12,
    fontWeight: '700',
  },
  glassBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  glassBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '900',
    textAlign: 'right',
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 5,
  },
  metaRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
  },
  ratingBox: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  separator: {
    color: 'rgba(255, 255, 255, 0.4)',
    fontSize: 14,
  },
  distanceBox: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 4,
  },
  distanceText: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '500',
  },
})
