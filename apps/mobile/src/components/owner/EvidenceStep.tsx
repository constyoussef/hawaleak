import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { AppText, Banner, Button, TextField } from '@/components/ui'
import { PhotoCard } from '@/components/staff/PhotoCard'
import { FormPage } from '@/components/staff/FormPage'
import {
  ACCURACY_WARN_M,
  EvidenceError,
  captureEvidence,
  evidenceErrorText,
  uploadEvidence,
  type Evidence,
} from '@/lib/evidence'
import { claimError, type EvidencePayload } from '@/lib/ownerClaims'
import { useOwnerStrings } from '@/i18n/owner'
import { space } from '@/theme'

export interface EvidenceStepProps {
  submitLabel: string
  /** Gets the uploaded photo (if any) and the note. A throw shows as an inline error. */
  onSubmit: (value: { photo?: EvidencePayload; note: string }) => Promise<void>
  /** An answer to "more information" may skip the photo. */
  photoOptional?: boolean
  noteRequired?: boolean
  noteLabel?: string
  noteHelper?: string
  /** Shown above the photo: what is needed, and why. */
  intro?: ReactNode
}

/** The photo is bad for this server: take another instead of resending it. */
const photoRefused = (e: unknown) => {
  const res = (e as { response?: { status?: number; data?: { message?: unknown } } })?.response
  const status = res?.status
  const message = typeof res?.data?.message === 'string' ? res.data.message : ''
  return (status === 400 || status === 409) && /photo/i.test(message)
}

/**
 * The evidence step shared by claims, draft submissions and answers: the
 * in-app camera (no gallery), GPS and its accuracy, an optional note. The
 * photo is uploaded once; a failed send reuses it unless the server refused it.
 */
export function EvidenceStep({
  submitLabel,
  onSubmit,
  photoOptional = false,
  noteRequired = false,
  noteLabel,
  noteHelper,
  intro,
}: EvidenceStepProps) {
  const t = useOwnerStrings()
  const [evidence, setEvidence] = useState<Evidence | null>(null)
  const [uploaded, setUploaded] = useState<EvidencePayload | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const take = async () => {
    setError(null)
    try {
      const taken = await captureEvidence()
      if (taken) {
        setEvidence(taken)
        setUploaded(null)
      }
    } catch (e) {
      setError(e instanceof EvidenceError ? evidenceErrorText(e.code) : evidenceErrorText('camera'))
    }
  }

  const ready = (!!evidence || photoOptional) && (!noteRequired || note.trim().length > 0)

  const submit = async () => {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      let photo = uploaded ?? undefined
      if (evidence && !photo) {
        photo = await uploadEvidence(evidence)
        setUploaded(photo)
      }
      await onSubmit({ photo, note: note.trim() })
    } catch (e) {
      if (e instanceof EvidenceError) {
        setError(evidenceErrorText(e.code))
      } else {
        if (photoRefused(e)) {
          setEvidence(null)
          setUploaded(null)
        }
        setError(claimError(e))
      }
    } finally {
      setBusy(false)
    }
  }

  const weak = !!evidence && evidence.accuracyM > ACCURACY_WARN_M

  return (
    <FormPage
      error={error}
      footer={
        <>
          <Button label={submitLabel} size="lg" fullWidth loading={busy} disabled={!ready} onPress={submit} />
          {!ready ? (
            <AppText variant="caption" color="ink2" style={styles.center}>
              {!evidence && !photoOptional ? t.evidenceStep.needPhotoFirst : t.evidenceStep.needNoteFirst}
            </AppText>
          ) : null}
        </>
      }
    >
      {intro}
      <View style={styles.block}>
        <PhotoCard
          uri={evidence?.uri}
          emptyLabel={photoOptional ? t.evidenceStep.emptyPhotoOptional : t.evidenceStep.emptyPhotoRequired}
          onPress={take}
        />
        {evidence ? (
          <AppText variant="caption" color="ink2">
            {t.evidenceStep.capturedInfo({ accuracy: evidence.accuracyM })}
          </AppText>
        ) : (
          <AppText variant="caption" color="ink2">
            {t.evidenceStep.cameraOnlyHint}
          </AppText>
        )}
        {weak ? (
          <Banner
            variant="warning"
            message={t.evidenceStep.gpsWeakWarning}
          />
        ) : null}
      </View>
      <TextField
        label={noteLabel ?? t.evidenceStep.defaultNoteLabel}
        helper={noteHelper}
        multiline
        maxLength={500}
        value={note}
        onChangeText={setNote}
      />
    </FormPage>
  )
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
  center: { textAlign: 'center' },
})
