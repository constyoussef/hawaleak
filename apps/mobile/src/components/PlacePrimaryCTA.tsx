import React from 'react'
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { IconButton } from '@/components/ui'
import { DARK, FONT, radius, space } from '@/theme'

interface PlacePrimaryCTAProps {
  onGoNow?: () => void
  onInfoPress?: () => void
}

/** Bottom action row over media. Laid out by the parent's footer. */
export const PlacePrimaryCTA: React.FC<PlacePrimaryCTAProps> = ({
  onGoNow,
  onInfoPress,
}) => {
  return (
    <View style={styles.container}>
      {/* Primary CTA — solid brand (RTL order - Right) */}
      <TouchableOpacity
        style={styles.primaryBtn}
        onPress={onGoNow}
        activeOpacity={0.88}
      >
        <Ionicons
          name="navigate-circle-outline"
          size={24}
          color={DARK.colors.onBrand}
        />
        <Text style={styles.primaryBtnText}>اذهب الآن</Text>
      </TouchableOpacity>

      {/* Info Button (RTL order - Left), only when there's something to show */}
      {onInfoPress && (
        <IconButton
          variant="media"
          icon="information-circle-outline"
          size={52}
          iconSize={24}
          accessibilityLabel="معلومات"
          onPress={onInfoPress}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row', // System RTL
    alignItems: 'center',
    gap: space.md,
  },
  primaryBtn: {
    flex: 1,
    height: 52,
    backgroundColor: DARK.colors.brand,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    ...DARK.elevation.raised,
  },
  primaryBtnText: {
    color: DARK.colors.onBrand,
    fontFamily: FONT.bold,
    writingDirection: 'rtl',
    fontSize: 17,
  },
})
