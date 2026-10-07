import React from 'react'
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ImageBackground,
  TouchableOpacity,
  Dimensions,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { MEDIA, useTheme, useThemedStyles, type Theme } from '@/theme'
import { useNearbyPlaces } from '@/hooks/usePlaces'
import { useDiscoverStore } from '@/store/useDiscoverStore'
import { displayName, formatDistance, placeTypeLabel } from '@/lib/format'
import { EmptyState, ErrorState, SkeletonRow } from '@/components/states/ListStates'

/** "Discover the best around you": nearest places (trending without location). */
export const PlaceStories: React.FC = () => {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const type = useDiscoverStore((s) => s.type)
  const { places, isLoading, isError, refetch, hasLocation } = useNearbyPlaces({ type, limit: 10 })

  return (
    <View style={styles.container}>
      {/* Section Header */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>{hasLocation ? 'اكتشف الأفضل حولك' : 'اكتشف الأفضل'}</Text>
        <TouchableOpacity style={styles.viewAllBtn} activeOpacity={0.7} onPress={() => router.push('/map')}>
          <Text style={styles.viewAllText}>عرض الكل</Text>
          <Ionicons name="chevron-back" size={14} color={colors.accent} />
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <SkeletonRow itemStyle={{ width: CARD_WIDTH, height: CARD_WIDTH * 1.35 }} />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : places.length === 0 ? (
        <EmptyState message="لا توجد أماكن قريبة منك بعد" />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storiesScroll}>
          {places.map((place) => (
            <TouchableOpacity
              key={place.id}
              style={styles.storyCard}
              activeOpacity={0.9}
              onPress={() => router.push(`/place/${place.id}`)}
            >
              <ImageBackground
                source={place.coverImage ? { uri: place.coverImage } : undefined}
                style={styles.storyImage}
                imageStyle={styles.storyImageStyle}
              >
                {/* Top Type Tag */}
                <View style={styles.typeTag}>
                  <Text style={styles.typeTagText}>{placeTypeLabel(place.type)}</Text>
                </View>

                {/* Bottom Dark Overlay */}
                <View style={styles.bottomOverlay}>
                  <Text style={styles.storyTitle} numberOfLines={1}>
                    {displayName(place)}
                  </Text>
                  <View style={styles.metaRow}>
                    <View style={styles.ratingBox}>
                      <Ionicons name="star" size={12} color={MEDIA.star} />
                      <Text style={styles.ratingText}>{place.rating.toFixed(1)}</Text>
                    </View>
                    {place.distanceKm !== undefined && (
                      <View style={styles.distanceBox}>
                        <Ionicons name="location-outline" size={12} color={MEDIA.ink3} />
                        <Text style={styles.distanceText}>{formatDistance(place.distanceKm)}</Text>
                      </View>
                    )}
                  </View>
                </View>
              </ImageBackground>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  )
}

const CARD_WIDTH = Dimensions.get('window').width * 0.38

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      marginTop: 8,
      marginBottom: 16,
    },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      marginBottom: 12,
    },
    sectionTitle: {
      color: t.colors.ink,
      fontSize: 20,
      fontWeight: '800',
    },
    viewAllBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    viewAllText: {
      color: t.colors.accent,
      fontSize: 13,
      fontWeight: '700',
    },
    storiesScroll: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      gap: 12,
    },
    storyCard: {
      width: CARD_WIDTH,
      height: CARD_WIDTH * 1.35,
      borderRadius: 18,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    storyImage: {
      width: '100%',
      height: '100%',
      justifyContent: 'space-between',
    },
    storyImageStyle: {
      borderRadius: 18,
    },
    typeTag: {
      alignSelf: 'flex-start',
      backgroundColor: MEDIA.chip,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 10,
      margin: 10,
    },
    typeTagText: {
      color: MEDIA.ink,
      fontSize: 11,
      fontWeight: '700',
    },
    bottomOverlay: {
      backgroundColor: MEDIA.panel,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderBottomLeftRadius: 18,
      borderBottomRightRadius: 18,
      gap: 4,
    },
    storyTitle: {
      color: MEDIA.ink,
      fontSize: 13,
      fontWeight: '800',
      textAlign: 'right',
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
      gap: 8,
    },
    ratingBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    ratingText: {
      color: MEDIA.ink,
      fontSize: 12,
      fontWeight: '700',
    },
    distanceBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    distanceText: {
      color: MEDIA.ink3,
      fontSize: 12,
      fontWeight: '600',
    },
  })
