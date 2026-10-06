import { View, Text, StyleSheet } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Glass } from '@/components/glass'
import { DARK, MEDIA, crowdColor } from '@/theme'

interface PlaceInfoOverlayProps {
  title?: string
  crowdStatus?: 'LOW' | 'MODERATE' | 'HIGH' | string
  rating?: number
  distanceText?: string
  tags?: string[]
}

/** Title block over media. Laid out by the parent's footer row. */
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

  const level = crowdStatus === 'MODERATE' || crowdStatus === 'HIGH' ? crowdStatus : 'LOW'
  const statusColor = crowdColor(DARK, level)
  const statusText = getStatusText(crowdStatus)

  return (
    <View style={styles.container}>
      {/* Category Tags Row (RTL) */}
      <View style={styles.tagsRow}>
        <Glass level="thin" forceScheme="dark" radius={16} style={styles.badge}>
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <Text style={[styles.statusText, { color: statusColor }]}>{statusText}</Text>
        </Glass>

        {tags.map((tag, idx) => (
          <Glass key={idx} level="thin" forceScheme="dark" radius={16} style={styles.badge}>
            <Text style={styles.tagText}>{tag}</Text>
          </Glass>
        ))}
      </View>

      {/* Place Title */}
      <Text style={styles.title}>{title}</Text>

      {/* Rating & Distance Meta Info Row */}
      <View style={styles.metaRow}>
        <View style={styles.ratingBox}>
          <Ionicons name="star" size={16} color={MEDIA.star} />
          <Text style={styles.ratingText}>{rating}</Text>
        </View>

        <Text style={styles.separator}>|</Text>

        <View style={styles.distanceBox}>
          <Ionicons name="location-outline" size={16} color={MEDIA.ink3} />
          <Text style={styles.distanceText}>{distanceText}</Text>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 8,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tagText: {
    color: MEDIA.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  title: {
    color: MEDIA.ink,
    fontSize: 32,
    fontWeight: '900',
    textAlign: 'right',
    textShadowColor: MEDIA.textShadow,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ratingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    color: MEDIA.ink,
    fontSize: 15,
    fontWeight: '800',
  },
  separator: {
    color: MEDIA.ink2,
    fontSize: 14,
  },
  distanceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  distanceText: {
    color: MEDIA.ink3,
    fontSize: 13,
    fontWeight: '500',
  },
})
