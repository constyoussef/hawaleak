import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { IconButton, Text } from '@/components/ui'
import { space } from '@/theme'

export interface ReelHeaderProps {
  hasVideo?: boolean
  isMuted?: boolean
  onSoundToggle?: () => void
}

/** Top bar over a reel: account, wordmark, sound. Media chips in any theme. */
export function ReelHeader({ hasVideo, isMuted = true, onSoundToggle }: ReelHeaderProps) {
  const router = useRouter()
  const sound = hasVideo && onSoundToggle
  return (
    <View style={styles.container}>
      <IconButton
        variant="media"
        icon="person-outline"
        accessibilityLabel="حسابي"
        onPress={() => router.push('/profile')}
      />
      <Text variant="title1" color="brand" accessibilityRole="header">
        حواليك
      </Text>
      {sound ? (
        <IconButton
          variant="media"
          icon={isMuted ? 'volume-mute-outline' : 'volume-high-outline'}
          accessibilityLabel={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
          onPress={onSoundToggle}
        />
      ) : (
        // Keeps the wordmark centred when there is no sound to toggle.
        <View style={styles.spacer} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    zIndex: 20,
  },
  spacer: { width: 44 },
})
