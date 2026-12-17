import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { AppText, Button, Screen, TextField } from '@/components/ui'
import { useDeliveryStrings } from '@/i18n/delivery'
import { radius, space, useTheme } from '@/theme'

/** "إيه المشكلة؟": a reason from the list or in the rider's own words (3 letters at least). */
export function ProblemReport({ onSend, onCancel }: { onSend: (reason: string) => void; onCancel: () => void }) {
  const { colors } = useTheme()
  const s = useDeliveryStrings()
  const [reason, setReason] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const ok = reason.trim().length >= 3
  const choose = (text: string | null) => {
    setPicked(text)
    setReason(text ?? '')
  }
  const options: (string | null)[] = [
    s.problemReasons.r1,
    s.problemReasons.r2,
    s.problemReasons.r3,
    s.problemReasons.r4,
    null,
  ]
  return (
    <Screen
      footer={
        <>
          <Button label={s.send} disabled={!ok} onPress={() => onSend(reason.trim())} />
          <Button label={s.cancel} variant="text" onPress={onCancel} />
        </>
      }
    >
      <View accessibilityLabel={s.problemTitle} style={{ gap: space.sm }}>
        <AppText variant="heading">{s.problemTitle}</AppText>
        <AppText variant="body" tone="ink2">
          {s.problemHint}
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
              accessibilityLabel={text ?? s.problemOther}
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
                {text ?? s.problemOther}
              </AppText>
            </Pressable>
          )
        })}
      </View>
      <TextField label={s.reasonLabel} value={reason} onChangeText={(t) => { setReason(t); setPicked(null) }} multiline maxLength={500} />
      {!ok && reason.length > 0 ? (
        <AppText variant="bodySmall" tone="danger" accessibilityRole="alert">
          {s.reasonTooShort}
        </AppText>
      ) : null}
    </Screen>
  )
}
