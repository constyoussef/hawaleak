import React from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import { IconButton } from '@/components/ui'
import { DARK, FONT, space } from '@/theme'

export interface PlaceHeaderProps {
  hasVideo?: boolean
  isMuted?: boolean
  onSoundToggle?: () => void
  /** Show a back button (the place screen has no native header). */
  showBack?: boolean
}

/** Header over full-screen media — dark media chips, whatever the theme. */
export const PlaceHeader: React.FC<PlaceHeaderProps> = ({
  hasVideo,
  isMuted = true,
  onSoundToggle,
  showBack,
}) => {
  const router = useRouter()

  return (
    <View style={styles.container}>
      {/* Right (RTL): back button or user profile avatar */}
      {showBack ? (
        <IconButton
          variant="media"
          icon="chevron-forward"
          accessibilityLabel="رجوع"
          onPress={() => router.back()}
        />
      ) : (
        <IconButton
          variant="media"
          icon="person-outline"
          accessibilityLabel="حسابي"
          onPress={() => router.push('/profile')}
        />
      )}

      {/* Center: Brand Logo */}
      <Text style={styles.logoText}>حواليك</Text>

      {/* Left (RTL): Action buttons for Notification & Sound toggle */}
      <View style={styles.leftActions}>
        {hasVideo && onSoundToggle && (
          <IconButton
            variant="media"
            icon={isMuted ? 'volume-mute-outline' : 'volume-high-outline'}
            accessibilityLabel={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
            onPress={onSoundToggle}
          />
        )}
        <IconButton
          variant="media"
          icon="notifications-outline"
          accessibilityLabel="الإشعارات"
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row', // System RTL layout
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingTop: space.md - 2,
    paddingBottom: space.md - 2,
    zIndex: 20,
  },
  logoText: {
    color: DARK.colors.accent,
    fontFamily: FONT.bold,
    writingDirection: 'rtl',
    fontSize: 24,
    letterSpacing: 1,
  },
  leftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
})
