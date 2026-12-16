import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui'
import { ai } from '@/i18n/ai'
import { space } from '@/theme'
import { AiChip } from './AiChip'

export interface AiLocationGateProps {
  /** null: not asked yet. `denied`: refused. `blocked`: refused and the system will not ask again. */
  denied: null | 'denied' | 'blocked'
  onUseMyLocation: () => void
  onChooseArea: () => void
  onOpenSettings: () => void
  onSkip: () => void
}

/**
 * Shown when a message has no place to search around: no usable device fix
 * and no chosen area. The words are held until the person picks one (or
 * skips, which sends `none`).
 */
export function AiLocationGate({
  denied,
  onUseMyLocation,
  onChooseArea,
  onOpenSettings,
  onSkip,
}: AiLocationGateProps) {
  const body =
    denied === 'blocked'
      ? ai.gate.blocked
      : denied === 'denied'
        ? ai.gate.denied
        : ai.gate.body
  return (
    <View testID="ai-location-gate" style={styles.box}>
      <Text variant="bodyLarge" accessibilityRole="header">
        {ai.gate.title}
      </Text>
      <Text variant="body" color="ink2">
        {body}
      </Text>
      <View style={styles.options}>
        {denied === null ? (
          <AiChip
            label={ai.clarify.useMyLocation}
            icon="locate-outline"
            onPress={onUseMyLocation}
          />
        ) : null}
        <AiChip
          label={ai.clarify.chooseArea}
          icon="map-outline"
          onPress={onChooseArea}
        />
        {denied === 'blocked' ? (
          <AiChip
            label={ai.clarify.openSettings}
            icon="settings-outline"
            onPress={onOpenSettings}
          />
        ) : null}
        <AiChip label={ai.gate.skip} onPress={onSkip} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: space.md },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
