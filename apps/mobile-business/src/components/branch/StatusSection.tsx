import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { StatusOverride } from '@hawaleak/types'
import { AppText, Banner, Button, Sheet } from '@/components/ui'
import { setBranchStatus } from '@/lib/ownerApi'
import {
  UNTIL_PRESETS,
  activeOverride,
  overrideLabel,
  overrideUntil,
  type UntilPreset,
} from '@/lib/ownerStatus'
import { radius, space, useTheme } from '@/theme'
import { Section, type SectionProps } from './Section'
import { useSaver } from './useSaver'

export const STATUS_TEXT = {
  title: 'فاتح ولا مقفول دلوقتي؟',
  open: 'فاتح دلوقتي',
  closed: 'مقفول دلوقتي',
  closeIt: 'اقفل مؤقتاً',
  openIt: 'افتح مؤقتاً',
  closeUntil: 'مقفول لحد إمتى؟',
  openUntil: 'فاتح لحد إمتى؟',
  clear: 'رجّع للمواعيد العادية',
} as const

/** The one-tap open/closed override (PUT /owner/places/:id/status). */
export function StatusSection({ place, onPlace, canEdit }: SectionProps) {
  const { colors } = useTheme()
  const saver = useSaver()
  const [sheet, setSheet] = useState(false)
  const override = activeOverride(place)
  const isOpen = place.openStatus?.openNow === true

  const send = async (input: { status: StatusOverride | null; until?: string }) => {
    const next = await saver.run(() => setBranchStatus(place.id, input))
    if (next) {
      setSheet(false)
      onPlace(next)
    }
  }

  return (
    <Section title={STATUS_TEXT.title} error={saver.error && !sheet ? saver.error : null} saved={saver.saved}>
      <AppText variant="heading" style={{ color: isOpen ? colors.open : colors.closed }}>
        {isOpen ? STATUS_TEXT.open : STATUS_TEXT.closed}
      </AppText>
      {override ? <Banner message={overrideLabel(override)} /> : null}
      {canEdit ? (
        <View style={{ gap: space.sm }}>
          <Button
            label={isOpen ? STATUS_TEXT.closeIt : STATUS_TEXT.openIt}
            onPress={() => {
              saver.clear()
              setSheet(true)
            }}
          />
          {override ? (
            <Button
              variant="secondary"
              label={STATUS_TEXT.clear}
              loading={saver.saving && !sheet}
              onPress={() => void send({ status: null })}
            />
          ) : null}
        </View>
      ) : null}
      <Sheet visible={sheet} onClose={() => setSheet(false)} title={isOpen ? STATUS_TEXT.closeUntil : STATUS_TEXT.openUntil}>
        <PresetList
          disabled={saver.saving}
          onPick={(key) =>
            void send({
              status: isOpen ? StatusOverride.CLOSED : StatusOverride.OPEN,
              until: overrideUntil(key),
            })
          }
        />
        {saver.error ? <Banner variant="warning" message={saver.error} /> : null}
      </Sheet>
    </Section>
  )
}

function PresetList({ onPick, disabled }: { onPick: (k: UntilPreset) => void; disabled: boolean }) {
  const { colors } = useTheme()
  return (
    <View style={{ gap: space.sm }}>
      {UNTIL_PRESETS.map((p) => (
        <Pressable
          key={p.key}
          accessibilityRole="button"
          accessibilityLabel={p.label}
          disabled={disabled}
          onPress={() => onPick(p.key)}
          style={{
            minHeight: 56,
            justifyContent: 'center',
            paddingHorizontal: space.lg,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.separator,
            backgroundColor: colors.surface,
            opacity: disabled ? 0.5 : 1,
          }}
        >
          <AppText variant="body">{p.label}</AppText>
        </Pressable>
      ))}
    </View>
  )
}
