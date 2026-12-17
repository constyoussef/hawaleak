import { StyleSheet, View } from 'react-native'
import { Button, IconButton } from '@/components/ui'
import { useReelsStrings } from '@/i18n/reels'
import { space } from '@/theme'

interface ReelPrimaryCTAProps {
  onGoNow: () => void
  onInfoPress?: () => void
}

/** Bottom action row over a reel: directions, then the place profile. */
export function ReelPrimaryCTA({ onGoNow, onInfoPress }: ReelPrimaryCTAProps) {
  const t = useReelsStrings()
  return (
    <View style={styles.container}>
      <Button
        label={t.goNow}
        icon="navigate-outline"
        size="lg"
        onPress={onGoNow}
        style={styles.primary}
      />
      {onInfoPress ? (
        <IconButton
          variant="media"
          icon="information-circle-outline"
          size={56}
          iconSize={24}
          accessibilityLabel={t.infoA11y}
          onPress={onInfoPress}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  primary: { flex: 1 },
})
