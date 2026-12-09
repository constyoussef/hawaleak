import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { StatusOverride, type OwnerPlace } from '@hawaleak/types'
import { placeCategory } from '@/lib/categories'
import {
  AppText,
  Banner,
  Button,
  ErrorState,
  ListRow,
  ListSection,
  Sheet,
  StatusPill,
  Toggle,
  useToast,
} from '@/components/ui'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useOwnerPlace, useSetStatus } from '@/hooks/useOwner'
import { SAVED_MESSAGE, SAVE_FAILED_MESSAGE } from '@/hooks/useSaveFeedback'
import { displayName, relativeUpdateLabel } from '@/lib/format'
import { UNTIL_PRESETS, activeOverride, overrideLabel, overrideUntil } from '@/lib/ownerStatus'
import { useAuthStore } from '@/store/useAuthStore'
import { space, useThemedStyles, type Theme } from '@/theme'

/** "مكاني": the big open/closed toggle first, then what the owner can change. */
export default function OwnerPlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const styles = useThemedStyles(makeStyles)
  const { data: place, isPending, isError, refetch } = useOwnerPlace(id)

  if (isPending) return <ScreenSkeleton />
  if (isError || !place)
    return (
      <View style={styles.pad}>
        <ErrorState onRetry={refetch} />
      </View>
    )
  return <PlaceBody place={place} />
}

function PlaceBody({ place }: { place: OwnerPlace }) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const toast = useToast()
  const phone = useAuthStore((s) => s.user?.phone)
  const setStatus = useSetStatus(place.id)
  const [sheet, setSheet] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const override = activeOverride(place)
  const isOpen = place.openStatus?.openNow === true
  const go = (screen: string) =>
    router.push({ pathname: `/owner/[id]/${screen}`, params: { id: place.id } } as unknown as Href)

  const send = (input: { status: StatusOverride | null; until?: string }) => {
    if (setStatus.isPending) return
    setError(null)
    setStatus.mutate(input, {
      onSuccess: () => {
        setSheet(false)
        toast.show(SAVED_MESSAGE)
      },
      onError: () => setError(SAVE_FAILED_MESSAGE),
    })
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <AppText variant="title1" accessibilityRole="header">
          {displayName(place)}
        </AppText>
        <StatusPill status={place.openStatus} />
      </View>

      <Toggle
        value={isOpen}
        onChange={() => {
          setError(null)
          setSheet(true)
        }}
        title={{ on: 'فاتح دلوقتي', off: 'مقفول دلوقتي' }}
        subtitle={{ on: 'دوس لو هتقفل', off: 'دوس لو هتفتح' }}
      />

      {override ? (
        <Banner
          variant="info"
          message={overrideLabel(override)}
          action={{ label: 'رجّع للمواعيد العادية', onPress: () => send({ status: null }) }}
        />
      ) : null}
      {error && !sheet ? <Banner variant="warning" message={error} /> : null}

      <ListSection header="بيانات المكان">
        <ListRow icon="time-outline" title="المواعيد" chevron onPress={() => go('hours')} />
        <ListRow
          icon="call-outline"
          title="الأرقام"
          value={place.phone ?? undefined}
          chevron
          onPress={() => go('contact')}
        />
        <ListRow icon="images-outline" title="الصور" chevron onPress={() => go('photos')} />
        <ListRow
          icon="restaurant-outline"
          title="بيقدّم إيه / التوصيل"
          subtitle={place.offerings ?? undefined}
          chevron
          onPress={() => go('details')}
        />
        {placeCategory(place).supportsDoctors ? (
          <ListRow icon="medkit-outline" title="الدكاترة" chevron onPress={() => go('doctors')} />
        ) : null}
      </ListSection>

      <AppText variant="caption" color="ink2" style={styles.updated}>
        آخر تحديث: {relativeUpdateLabel(place.updatedAt)}
      </AppText>
      <Button
        label="ضيف مكان تاني بكارت"
        variant="secondary"
        icon="add"
        onPress={() =>
          router.push({ pathname: '/owner/start', params: { mode: 'claim', phone: phone ?? '' } })
        }
      />

      <Sheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title={isOpen ? 'مقفول لحد إمتى؟' : 'فاتح لحد إمتى؟'}
      >
        <ListSection>
          {UNTIL_PRESETS.map((p) => (
            <ListRow
              key={p.key}
              title={p.label}
              chevron
              onPress={() =>
                send({
                  status: isOpen ? StatusOverride.CLOSED : StatusOverride.OPEN,
                  until: overrideUntil(p.key),
                })
              }
            />
          ))}
        </ListSection>
        {error ? <Banner variant="warning" message={error} /> : null}
        {setStatus.isPending ? (
          <AppText variant="caption" color="ink2" style={styles.updated}>
            بنحفظ…
          </AppText>
        ) : null}
      </Sheet>
    </ScrollView>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    pad: { padding: space.lg },
    content: { padding: space.lg, gap: space.xl, paddingBottom: space.xxxl },
    header: { gap: space.sm },
    updated: { textAlign: 'center' },
  })
