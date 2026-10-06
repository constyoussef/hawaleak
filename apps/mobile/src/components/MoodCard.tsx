import React from 'react'
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ImageBackground,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { MoodOption } from '../store/useMoodStore'
import { MEDIA, useTheme, useThemedStyles, type Theme } from '@/theme'

interface MoodCardProps {
  item: MoodOption
  isSelected: boolean
  onPress: () => void
}

export const MoodCard: React.FC<MoodCardProps> = ({
  item,
  isSelected,
  onPress,
}) => {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  return (
    <TouchableOpacity
      style={[styles.cardContainer, isSelected && styles.selectedCard]}
      onPress={onPress}
      activeOpacity={0.88}
    >
      <ImageBackground
        source={{ uri: item.bgImage }}
        style={styles.bgImage}
        imageStyle={styles.imageStyle}
      >
        <View style={styles.overlay}>
          {/* Optional Top Badge Tag (e.g. "مقترح") */}
          {item.badge ? (
            <View style={styles.badgeTag}>
              <Text style={styles.badgeText}>{item.badge}</Text>
            </View>
          ) : (
            <View />
          )}

          {/* Center Circular Icon Badge */}
          <View
            style={[
              styles.iconCircle,
              isSelected ? styles.selectedIconCircle : styles.defaultIconCircle,
            ]}
          >
            <Ionicons
              name={item.iconName as any}
              size={22}
              color={isSelected ? colors.onBrand : MEDIA.ink}
            />
          </View>

          {/* Bottom Title Text */}
          <View style={styles.titleContainer}>
            <Text style={styles.titleText}>{item.title}</Text>
          </View>
        </View>
      </ImageBackground>
    </TouchableOpacity>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    cardContainer: {
      width: '48%',
      height: 160,
      borderRadius: 22,
      overflow: 'hidden',
      marginBottom: 14,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    selectedCard: {
      borderColor: t.colors.accent,
      shadowColor: t.colors.accent,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.35,
      shadowRadius: 8,
      elevation: 6,
    },
    bgImage: {
      flex: 1,
      width: '100%',
      height: '100%',
    },
    imageStyle: {
      borderRadius: 20,
    },
    overlay: {
      flex: 1,
      backgroundColor: MEDIA.dim,
      padding: 12,
      justifyContent: 'space-between',
    },
    badgeTag: {
      alignSelf: 'flex-start',
      backgroundColor: t.colors.brand,
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 12,
    },
    badgeText: {
      color: t.colors.onBrand,
      fontSize: 11,
      fontWeight: '700',
    },
    iconCircle: {
      width: 42,
      height: 42,
      borderRadius: 21,
      justifyContent: 'center',
      alignItems: 'center',
      alignSelf: 'flex-end',
    },
    defaultIconCircle: {
      backgroundColor: MEDIA.chip,
      borderWidth: 1,
      borderColor: MEDIA.chipBorder,
    },
    selectedIconCircle: {
      backgroundColor: t.colors.brand,
    },
    titleContainer: {
      alignItems: 'flex-end',
    },
    titleText: {
      color: MEDIA.ink,
      fontSize: 18,
      fontWeight: '800',
      textAlign: 'right',
      textShadowColor: MEDIA.textShadow,
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
  })
