import { View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import { getBranchText, useBranchText } from '@/i18n/branch'
import { AppText, Banner, Button, StatusPill } from '@/components/ui'
import { overrideLabel } from '@/lib/ownerStatus'
import { space } from '@/theme'
import { Section, type SectionProps } from './Section'
import { StatusSheet } from './StatusSheet'
import { useStatusControl } from './useStatusControl'

/** Arabic copy, kept for tests and existing callers; the component follows the active language. */
export const STATUS_TEXT = getBranchText('ar').status

/** The one-tap open/closed override (PUT /owner/places/:id/status). */
export function StatusSection({ place, onPlace, canEdit }: SectionProps) {
  const STATUS_TEXT = useBranchText().status
  const { locale } = useLocale()
  const c = useStatusControl(place, onPlace)
  return (
    <Section title={STATUS_TEXT.title} error={c.saver.error && !c.sheet ? c.saver.error : null} saved={c.saver.saved}>
      <StatusPill open={c.isOpen} label={c.isOpen ? STATUS_TEXT.open : STATUS_TEXT.closed} />
      {c.override ? <Banner message={overrideLabel(c.override, new Date(), locale)} /> : null}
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
