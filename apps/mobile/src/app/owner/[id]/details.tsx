import { useState } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import type { OwnerPlace } from '@hawaleak/types'
import { Button, ErrorState, ListRow, ListSection, TextField } from '@/components/ui'
import { FormScreen } from '@/components/layout/FormScreen'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useOwnerPlace, useUpdateOwnerPlace } from '@/hooks/useOwner'
import { useSaveFeedback } from '@/hooks/useSaveFeedback'
import { OFFERINGS_MAX, buildDetailsUpdate } from '@/lib/ownerPayload'
import { space, useTheme } from '@/theme'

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
  const { colors } = useTheme()
  const save = useUpdateOwnerPlace(place.id)
  const feedback = useSaveFeedback()
  const [offerings, setOfferings] = useState(place.offerings ?? '')
  const [hasDelivery, setHasDelivery] = useState(place.hasDelivery)

  return (
    <FormScreen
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
        <ListRow
          title="عندكم توصيل؟"
          onPress={() => setHasDelivery((v) => !v)}
          trailing={
            <Switch
              accessibilityLabel="عندكم توصيل؟"
              value={hasDelivery}
              onValueChange={setHasDelivery}
              trackColor={{ true: colors.brand, false: colors.surface3 }}
            />
          }
        />
      </ListSection>
    </FormScreen>
  )
}

const styles = StyleSheet.create({ pad: { padding: space.lg } })
