import { useState } from 'react'
import { Alert, ScrollView, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import type { OwnerPlace } from '@hawaleak/types'
import { BigButton, Field, FormFooter } from '@/components/owner/OwnerUI'
import { ErrorState, LoadingState } from '@/components/states/ListStates'
import { useOwnerPlace, useUpdateOwnerPlace } from '@/hooks/useOwner'
import { buildContactUpdate, phoneProblem } from '@/lib/ownerPayload'
import { space } from '@/theme'

export default function OwnerContactScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data: place, isPending, isError, refetch } = useOwnerPlace(id)
  if (isPending) return <LoadingState />
  if (isError || !place) return <ErrorState onRetry={refetch} />
  return <ContactBody place={place} />
}

function ContactBody({ place }: { place: OwnerPlace }) {
  const router = useRouter()
  const save = useUpdateOwnerPlace(place.id)
  const [phone, setPhone] = useState(place.phone ?? '')
  const [whatsapp, setWhatsapp] = useState(place.whatsapp ?? '')
  const problem = phoneProblem(phone) ?? phoneProblem(whatsapp)

  const submit = () =>
    save.mutate(buildContactUpdate(phone, whatsapp), {
      onSuccess: () => {
        Alert.alert('اتحفظ ✓')
        router.back()
      },
      onError: () => Alert.alert('الحفظ فشل', 'اتأكد من النت وجرّب تاني.'),
    })

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg }} keyboardShouldPersistTaps="handled">
        <Field
          label="رقم التليفون"
          hint="الرقم اللي الناس بتتصل بيه. زي 01012345678"
          placeholder="01012345678"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
        />
        <Field
          label="رقم الواتساب"
          hint={problem ?? 'سيبه فاضي لو مفيش واتساب'}
          placeholder="01012345678"
          keyboardType="phone-pad"
          value={whatsapp}
          onChangeText={setWhatsapp}
        />
      </ScrollView>
      <FormFooter>
        <BigButton label="حفظ" onPress={submit} busy={save.isPending} disabled={!!problem} />
      </FormFooter>
    </View>
  )
}
