import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import type { OwnerPlace } from '@hawaleak/types'
import { Button, ErrorState, ListSection, TextField } from '@/components/ui'
import { SwitchField } from '@/components/staff/SwitchField'
import { FormPage } from '@/components/staff/FormPage'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useOwnerPlace, useUpdateOwnerPlace } from '@/hooks/useOwner'
import { useSaveFeedback } from '@/hooks/useSaveFeedback'
import { OFFERINGS_MAX, buildDetailsUpdate } from '@/lib/ownerPayload'
import { space } from '@/theme'

export default function OwnerDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data: place, isPending, isError, refetch } = useOwnerPlace(id)
  if (isPending) return <ScreenSkeleton rows={2} />
  if (isError || !place)
    return (
      <View style={styles.pad}>
        <ErrorState onRetry={refetch} />
      </View>
    )
  return <DetailsBody place={place} />
}

function DetailsBody({ place }: { place: OwnerPlace }) {
  const save = useUpdateOwnerPlace(place.id)
  const feedback = useSaveFeedback()
  const [offerings, setOfferings] = useState(place.offerings ?? '')
  const [hasDelivery, setHasDelivery] = useState(place.hasDelivery)

  return (
    <FormPage
      title="بيقدّم إيه / التوصيل"
      kicker="مكاني"
      error={feedback.error}
      footer={
        <Button
          label="حفظ"
          size="lg"
          fullWidth
          loading={save.isPending}
          onPress={() => save.mutate(buildDetailsUpdate(offerings, hasDelivery), feedback.handlers)}
        />
      }
    >
      <TextField
        label="بتقدّم إيه؟"
        helper={`اكتب الحاجات اللي عندكم، مثلاً: بيتزا، كريب، مشروبات. (${offerings.length}/${OFFERINGS_MAX})`}
        multiline
        maxLength={OFFERINGS_MAX}
        value={offerings}
        onChangeText={setOfferings}
      />
      <ListSection>
        <SwitchField title="عندكم توصيل؟" value={hasDelivery} onChange={setHasDelivery} />
      </ListSection>
    </FormPage>
  )
}

const styles = StyleSheet.create({ pad: { padding: space.lg } })
