import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import type { OwnerPlace } from '@hawaleak/types'
import { Button, ErrorState, TextField } from '@/components/ui'
import { FormPage } from '@/components/staff/FormPage'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useOwnerPlace, useUpdateOwnerPlace } from '@/hooks/useOwner'
import { useSaveFeedback } from '@/hooks/useSaveFeedback'
import { buildContactUpdate, phoneProblem } from '@/lib/ownerPayload'
import { space } from '@/theme'

export default function OwnerContactScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data: place, isPending, isError, refetch } = useOwnerPlace(id)
  if (isPending) return <ScreenSkeleton rows={2} />
  if (isError || !place)
    return (
      <View style={styles.pad}>
        <ErrorState onRetry={refetch} />
      </View>
    )
  return <ContactBody place={place} />
}

function ContactBody({ place }: { place: OwnerPlace }) {
  const save = useUpdateOwnerPlace(place.id)
  const feedback = useSaveFeedback()
  const [phone, setPhone] = useState(place.phone ?? '')
  const [whatsapp, setWhatsapp] = useState(place.whatsapp ?? '')
  const phoneError = phoneProblem(phone)
  const whatsappError = phoneProblem(whatsapp)

  return (
    <FormPage
      title="الأرقام"
      kicker="مكاني"
      error={feedback.error}
      footer={
        <Button
          label="حفظ"
          size="lg"
          fullWidth
          loading={save.isPending}
          disabled={!!phoneError || !!whatsappError}
          onPress={() => save.mutate(buildContactUpdate(phone, whatsapp), feedback.handlers)}
        />
      }
    >
      <TextField
        label="رقم التليفون"
        helper="الرقم اللي الناس بتتصل بيه."
        error={phoneError ?? undefined}
        placeholder="01012345678"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        ltr
        value={phone}
        onChangeText={setPhone}
      />
      <TextField
        label="رقم الواتساب"
        helper="سيبه فاضي لو مفيش واتساب."
        error={whatsappError ?? undefined}
        placeholder="01012345678"
        keyboardType="phone-pad"
        ltr
        value={whatsapp}
        onChangeText={setWhatsapp}
      />
    </FormPage>
  )
}

const styles = StyleSheet.create({ pad: { padding: space.lg } })
