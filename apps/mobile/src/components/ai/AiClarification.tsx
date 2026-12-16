import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui'
import { AiChip } from './AiChip'
import { aiKey } from '@/i18n/ai'
import { space } from '@/theme'
import type { ClarificationOption, ClarificationPayload } from '@/lib/ai/types'

export interface AiClarificationProps {
  payload: ClarificationPayload
  /** False once the conversation moved on: the options stay visible but quiet. */
  active: boolean
  onChoose: (option: ClarificationOption, label: string) => void
}

/** A question with its options as chips. For `askFor: 'location'` the options are "use my location" and "choose an area". */
export function AiClarification({
  payload,
  active,
  onChoose,
}: AiClarificationProps) {
  const question = payload.questionKey
    ? aiKey(payload.questionKey)
    : payload.text
  return (
    <View style={styles.box}>
      {question ? (
        <Text variant="bodyLarge" accessibilityRole="header">
          {question}
        </Text>
      ) : null}
      <View style={styles.options}>
        {payload.options.map((option) => {
          const label = option.labelKey
            ? aiKey(option.labelKey)
            : (option.label ?? option.id)
          return (
            <AiChip
              key={option.id}
              label={label}
              disabled={!active}
              icon={
                option.id === 'use_location'
                  ? 'locate-outline'
                  : option.id === 'pick_area' || option.id === 'choose_area'
                    ? 'map-outline'
                    : undefined
              }
              onPress={() => onChoose(option, label)}
            />
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: space.md },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
