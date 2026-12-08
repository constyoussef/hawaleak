import { StyleSheet, View } from 'react-native'
import { Button, IconButton } from '@/components/ui'
import { space } from '@/theme'

interface ReelPrimaryCTAProps {
  onGoNow: () => void
  onInfoPress?: () => void
}

/** Bottom action row over a reel: directions, then the place profile. */
export function ReelPrimaryCTA({ onGoNow, onInfoPress }: ReelPrimaryCTAProps) {
  return (
    <View style={styles.container}>
      <Button
        label="اذهب الآن"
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
          accessibilityLabel="معلومات"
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
