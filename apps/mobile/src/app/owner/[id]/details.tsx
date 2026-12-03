import { useState } from 'react'
import { Alert, ScrollView, StyleSheet, Switch, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import type { OwnerPlace } from '@hawaleak/types'
import { BigButton, Field, FormFooter } from '@/components/owner/OwnerUI'
import { ErrorState, LoadingState } from '@/components/states/ListStates'
import { AppText } from '@/components/ui'
import { useOwnerPlace, useUpdateOwnerPlace } from '@/hooks/useOwner'
import { OFFERINGS_MAX, buildDetailsUpdate } from '@/lib/ownerPayload'
import { space, useTheme } from '@/theme'

export default function OwnerDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data: place, isPending, isError, refetch } = useOwnerPlace(id)
  if (isPending) return <LoadingState />
  if (isError || !place) return <ErrorState onRetry={refetch} />
  return <DetailsBody place={place} />
}

function DetailsBody({ place }: { place: OwnerPlace }) {
  const { colors } = useTheme()
  const router = useRouter()
  const save = useUpdateOwnerPlace(place.id)
  const [offerings, setOfferings] = useState(place.offerings ?? '')
  const [hasDelivery, setHasDelivery] = useState(place.hasDelivery)

  const submit = () =>
    save.mutate(buildDetailsUpdate(offerings, hasDelivery), {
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
          label="بتقدّم إيه؟"
          hint={`اكتب الحاجات اللي عندكم، مثلاً: بيتزا، كريب، مشروبات. (${offerings.length}/${OFFERINGS_MAX})`}
          multiline
          maxLength={OFFERINGS_MAX}
          value={offerings}
          onChangeText={setOfferings}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 }}>
          <AppText variant="headline">عندكم توصيل؟</AppText>
          <Switch value={hasDelivery} onValueChange={setHasDelivery} trackColor={{ true: colors.brand }} />
        </View>
      </ScrollView>
      <FormFooter>
        <BigButton label="حفظ" onPress={submit} busy={save.isPending} />
      </FormFooter>
    </View>
  )
}
