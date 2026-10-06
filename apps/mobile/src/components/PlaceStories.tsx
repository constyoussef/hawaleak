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
import { MEDIA, useTheme, useThemedStyles, type Theme } from '@/theme'

interface StoryPlace {
  id: string
  title: string
  image: string
  type: string
  rating: number
  distanceText: string
}

const STORY_PLACES: StoryPlace[] = [
  {
    id: 'story-1',
    title: 'مكان للاسترخاء',
    image:
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80',
    type: 'مكان هادئ',
    rating: 4.9,
    distanceText: '1.1 كم',
  },
  {
    id: 'story-2',
    title: 'مطعم راقي',
    image:
      'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80',
    type: 'مطعم',
    rating: 4.7,
    distanceText: '650 م',
  },
  {
    id: 'story-3',
    title: 'جيم متكامل',
    image:
      'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=600&q=80',
    type: 'جيم',
    rating: 4.6,
    distanceText: '1.2 كم',
  },
  {
    id: 'story-4',
    title: 'كافيه هادئ',
    image:
      'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=600&q=80',
    type: 'هادئ',
    rating: 4.8,
    distanceText: '850 م',
  },
]

export const PlaceStories: React.FC = () => {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  return (
    <View style={styles.container}>
      {/* Section Header */}
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>اكتشف الأفضل حولك</Text>
        <TouchableOpacity style={styles.viewAllBtn} activeOpacity={0.7}>
          <Text style={styles.viewAllText}>عرض الكل</Text>
          <Ionicons name="chevron-back" size={14} color={colors.accent} />
        </TouchableOpacity>
      </View>

      {/* Horizontal Stories Scroll */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.storiesScroll}
      >
        {STORY_PLACES.map((place) => (
          <TouchableOpacity
            key={place.id}
            style={styles.storyCard}
            activeOpacity={0.9}
          >
            <ImageBackground
              source={{ uri: place.image }}
              style={styles.storyImage}
              imageStyle={styles.storyImageStyle}
            >
              {/* Top Type Tag */}
              <View style={styles.typeTag}>
                <Text style={styles.typeTagText}>{place.type}</Text>
              </View>

              {/* Bottom Dark Overlay */}
              <View style={styles.bottomOverlay}>
                <Text style={styles.storyTitle} numberOfLines={1}>
                  {place.title}
                </Text>
                <View style={styles.metaRow}>
                  <View style={styles.ratingBox}>
                    <Ionicons name="star" size={12} color={MEDIA.star} />
                    <Text style={styles.ratingText}>{place.rating}</Text>
                  </View>
                  <View style={styles.distanceBox}>
                    <Ionicons
                      name="location-outline"
                      size={12}
                      color={MEDIA.ink3}
                    />
                    <Text style={styles.distanceText}>
                      {place.distanceText}
                    </Text>
                  </View>
                </View>
              </View>
            </ImageBackground>
          </TouchableOpacity>
        ))}
      </ScrollView>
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
