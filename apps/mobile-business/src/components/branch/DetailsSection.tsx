import { useState } from 'react'
import { getBranchText, useBranchText } from '@/i18n/branch'
import { Button, TextField } from '@/components/ui'
import { updateBranch } from '@/lib/ownerApi'
import { OFFERINGS_MAX, buildDetailsUpdate } from '@/lib/ownerPayload'
import { Section, type SectionProps } from './Section'
import { SwitchRow } from './SwitchRow'
import { useSaver } from './useSaver'

/** Arabic copy, kept for tests and existing callers; the component follows the active language. */
export const DETAILS_TEXT = getBranchText('ar').details

/** Offerings and delivery (PATCH /owner/places/:id). */
export function DetailsSection({ place, onPlace, canEdit }: SectionProps) {
  const DETAILS_TEXT = useBranchText().details
  const saver = useSaver()
  const [offerings, setOfferings] = useState(place.offerings ?? '')
  const [hasDelivery, setHasDelivery] = useState(place.hasDelivery)
  return (
    <Section title={DETAILS_TEXT.title} error={saver.error} saved={saver.saved}>
      <TextField
        label={DETAILS_TEXT.offerings}
        disabled={!canEdit}
        multiline
        maxLength={OFFERINGS_MAX}
        placeholder={DETAILS_TEXT.offeringsPlaceholder({ count: offerings.length, max: OFFERINGS_MAX })}
        value={offerings}
        onChangeText={setOfferings}
      />
      {canEdit ? (
        <>
          <SwitchRow title={DETAILS_TEXT.delivery} value={hasDelivery} onChange={setHasDelivery} />
          <Button
            label={DETAILS_TEXT.save}
            loading={saver.saving}
            onPress={async () => {
              const next = await saver.run(() =>
                updateBranch(place.id, buildDetailsUpdate(offerings, hasDelivery)),
              )
              if (next) onPlace(next)
            }}
          />
        </>
      ) : null}
    </Section>
  )
}
