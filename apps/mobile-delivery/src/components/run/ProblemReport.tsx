import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { AppText, Button, Screen, TextField } from '@/components/ui'
import { STR } from '@/lib/strings'
import { radius, space, useTheme } from '@/theme'

/** "إيه المشكلة؟": a reason from the list or in the rider's own words (3 letters at least). */
export function ProblemReport({ onSend, onCancel }: { onSend: (reason: string) => void; onCancel: () => void }) {
  const { colors } = useTheme()
  const [reason, setReason] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const ok = reason.trim().length >= 3
  const choose = (text: string | null) => {
    setPicked(text)
    setReason(text ?? '')
  }
  const options: (string | null)[] = [...STR.problemReasons, null]
  return (
    <Screen
      footer={
        <>
          <Button label={STR.send} disabled={!ok} onPress={() => onSend(reason.trim())} />
          <Button label={STR.cancel} variant="text" onPress={onCancel} />
        </>
      }
    >
      <View accessibilityLabel={STR.problemTitle} style={{ gap: space.sm }}>
        <AppText variant="heading">{STR.problemTitle}</AppText>
        <AppText variant="body" tone="ink2">
          {STR.problemHint}
        </AppText>
      </View>
      <View style={{ gap: space.sm }}>
        {options.map((text) => {
          const selected = text === picked
          return (
            <Pressable
              key={text ?? 'other'}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={text ?? STR.problemOther}
              onPress={() => choose(text)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.lg,
                minHeight: 56,
                paddingHorizontal: space.lg,
                borderRadius: radius.lg,
                borderWidth: 2,
                borderColor: selected ? colors.brandEdge : colors.separator,
                backgroundColor: selected ? colors.surface2 : colors.surface,
              }}
            >
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  borderWidth: 3,
                  borderColor: selected ? colors.brandText : colors.ink3,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brandText }} /> : null}
              </View>
              <AppText variant="headline" style={{ flex: 1 }}>
                {text ?? STR.problemOther}
              </AppText>
            </Pressable>
          )
        })}
      </View>
      <TextField label={STR.reasonLabel} value={reason} onChangeText={(t) => { setReason(t); setPicked(null) }} multiline maxLength={500} />
      {!ok && reason.length > 0 ? (
        <AppText variant="bodySmall" tone="danger" accessibilityRole="alert">
          {STR.reasonTooShort}
        </AppText>
      ) : null}
    </Screen>
  )
}
