import { View } from 'react-native'
import { AppText, Banner, Button, StatusPill } from '@/components/ui'
import { overrideLabel } from '@/lib/ownerStatus'
import { space } from '@/theme'
import { Section, type SectionProps } from './Section'
import { StatusSheet } from './StatusSheet'
import { useStatusControl } from './useStatusControl'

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
  const c = useStatusControl(place, onPlace)
  return (
    <Section title={STATUS_TEXT.title} error={c.saver.error && !c.sheet ? c.saver.error : null} saved={c.saver.saved}>
      <StatusPill open={c.isOpen} label={c.isOpen ? STATUS_TEXT.open : STATUS_TEXT.closed} />
      {c.override ? <Banner message={overrideLabel(c.override)} /> : null}
      {canEdit ? (
        <View style={{ gap: space.sm }}>
          <Button label={c.isOpen ? STATUS_TEXT.closeIt : STATUS_TEXT.openIt} onPress={c.ask} />
          {c.override ? (
            <Button
              variant="secondary"
              label={STATUS_TEXT.clear}
              loading={c.saver.saving && !c.sheet}
              onPress={() => void c.clear()}
            />
          ) : null}
        </View>
      ) : null}
      <StatusSheet
        visible={c.sheet}
        isOpen={c.isOpen}
        saving={c.saver.saving}
        error={c.saver.error}
        onClose={() => c.setSheet(false)}
        onPick={(k) => void c.flipUntil(k)}
      />
    </Section>
  )
}
