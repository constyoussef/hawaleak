import { useState } from 'react'
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { PlaceType, StatusOverride, type OwnerPlace } from '@hawaleak/types'
import { OpenStatusLine } from '@/components/places/OpenStatusLine'
import { BigButton, MenuRow } from '@/components/owner/OwnerUI'
import { ErrorState, LoadingState } from '@/components/states/ListStates'
import { AppText, Surface } from '@/components/ui'
import { useOwnerPlace, useSetStatus } from '@/hooks/useOwner'
import { displayName, relativeUpdateLabel } from '@/lib/format'
import { UNTIL_PRESETS, activeOverride, overrideLabel, overrideUntil } from '@/lib/ownerStatus'
import { useAuthStore } from '@/store/useAuthStore'
import { MEDIA, radius, space, useThemedStyles, type Theme } from '@/theme'

/** "مكاني": open/closed toggle, then what the owner can change. */
export default function OwnerPlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data: place, isPending, isError, refetch } = useOwnerPlace(id)

  if (isPending) return <LoadingState />
  if (isError || !place) return <ErrorState onRetry={refetch} />
  return <PlaceBody place={place} />
}

function PlaceBody({ place }: { place: OwnerPlace }) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const phone = useAuthStore((s) => s.user?.phone)
  const setStatus = useSetStatus(place.id)
  const [sheet, setSheet] = useState(false)
  const override = activeOverride(place)
  const isOpen = place.openStatus?.openNow === true
  const go = (screen: string) =>
    router.push({ pathname: `/owner/[id]/${screen}`, params: { id: place.id } } as unknown as Href)

  const send = (input: { status: StatusOverride | null; until?: string }) =>
    setStatus.mutate(input, {
      onSuccess: () => setSheet(false),
      onError: () => Alert.alert('الحفظ فشل', 'اتأكد من النت وجرّب تاني.'),
    })

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Surface style={styles.header}>
        <AppText variant="title">{displayName(place)}</AppText>
        <OpenStatusLine status={place.openStatus} large />
      </Surface>

      <BigButton
        label={isOpen ? 'أنا مقفول دلوقتي' : 'أنا فاتح دلوقتي'}
        tone={isOpen ? 'danger' : 'brand'}
        onPress={() => setSheet(true)}
      />

      {override ? (
        <Surface variant="sunken" style={styles.override}>
          <AppText variant="label">{overrideLabel(override)}</AppText>
          <BigButton
            label="رجّع للمواعيد العادية"
            tone="soft"
            busy={setStatus.isPending}
            onPress={() => send({ status: null })}
          />
        </Surface>
      ) : null}

      <View style={styles.rows}>
        <MenuRow icon="time-outline" label="المواعيد" onPress={() => go('hours')} />
        <MenuRow icon="call-outline" label="الأرقام" sub={place.phone ?? undefined} onPress={() => go('contact')} />
        <MenuRow icon="images-outline" label="الصور" onPress={() => go('photos')} />
        <MenuRow
          icon="restaurant-outline"
          label="بيقدّم إيه / التوصيل"
          sub={place.offerings ?? undefined}
          onPress={() => go('details')}
        />
        {place.type === PlaceType.CLINIC ? (
          <MenuRow icon="medkit-outline" label="الدكاترة" onPress={() => go('doctors')} />
        ) : null}
      </View>

      <AppText variant="caption" color="ink2" style={styles.updated}>
        آخر تحديث: {relativeUpdateLabel(place.updatedAt)}
      </AppText>
      <BigButton
        label="ضيف مكان تاني بكارت"
        tone="soft"
        onPress={() =>
          router.push({ pathname: '/owner/start', params: { mode: 'claim', phone: phone ?? '' } })
        }
      />

      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable style={styles.backdrop} onPress={() => setSheet(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <AppText variant="title" style={styles.sheetTitle}>
              {isOpen ? 'مقفول لحد إمتى؟' : 'فاتح لحد إمتى؟'}
            </AppText>
            {UNTIL_PRESETS.map((p) => (
              <BigButton
                key={p.key}
                label={p.label}
                tone="soft"
                busy={setStatus.isPending}
                onPress={() =>
                  send({
                    status: isOpen ? StatusOverride.CLOSED : StatusOverride.OPEN,
                    until: overrideUntil(p.key),
                  })
                }
              />
            ))}
            <BigButton label="إلغاء" tone="soft" onPress={() => setSheet(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
    header: { padding: space.lg, gap: space.xs },
    override: { padding: space.lg, gap: space.md },
    rows: { gap: space.md },
    updated: { textAlign: 'center' },
    backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: MEDIA.dim },
    sheet: {
      gap: space.md,
      padding: space.xl,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      backgroundColor: t.colors.surface,
    },
    sheetTitle: { textAlign: 'center' },
  })
