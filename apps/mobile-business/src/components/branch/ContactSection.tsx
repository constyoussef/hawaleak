import { useState } from 'react'
import { Button, TextField } from '@/components/ui'
import { updateBranch } from '@/lib/ownerApi'
import { buildContactUpdate, phoneProblem } from '@/lib/ownerPayload'
import { Section, type SectionProps } from './Section'
import { useSaver } from './useSaver'

export const CONTACT_TEXT = {
  title: 'الأرقام',
  phone: 'رقم التليفون',
  phoneHelp: 'الرقم اللي الناس بتتصل بيه.',
  whatsapp: 'رقم الواتساب',
  whatsappHelp: 'سيبه فاضي لو مفيش واتساب.',
  save: 'حفظ الأرقام',
} as const

/** Phone and WhatsApp (PATCH /owner/places/:id). */
export function ContactSection({ place, onPlace, canEdit }: SectionProps) {
  const saver = useSaver()
  const [phone, setPhone] = useState(place.phone ?? '')
  const [whatsapp, setWhatsapp] = useState(place.whatsapp ?? '')
  const phoneError = phoneProblem(phone)
  const whatsappError = phoneProblem(whatsapp)
  return (
    <Section title={CONTACT_TEXT.title} error={saver.error} saved={saver.saved}>
      <TextField
        label={CONTACT_TEXT.phone}
        disabled={!canEdit}
        placeholder="01012345678"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        style={{ writingDirection: 'ltr', textAlign: 'left' }}
        value={phone}
        onChangeText={setPhone}
      />
      {phoneError ? <ErrorLine text={phoneError} /> : null}
      <TextField
        label={CONTACT_TEXT.whatsapp}
        disabled={!canEdit}
        placeholder="01012345678"
        keyboardType="phone-pad"
        style={{ writingDirection: 'ltr', textAlign: 'left' }}
        value={whatsapp}
        onChangeText={setWhatsapp}
      />
      {whatsappError ? <ErrorLine text={whatsappError} /> : null}
      {canEdit ? (
        <Button
          label={CONTACT_TEXT.save}
          loading={saver.saving}
          disabled={!!phoneError || !!whatsappError}
          onPress={async () => {
            const next = await saver.run(() => updateBranch(place.id, buildContactUpdate(phone, whatsapp)))
            if (next) onPlace(next)
          }}
        />
      ) : null}
    </Section>
  )
}

import { AppText } from '@/components/ui'
function ErrorLine({ text }: { text: string }) {
  return (
    <AppText variant="caption" tone="danger">
      {text}
    </AppText>
  )
}
