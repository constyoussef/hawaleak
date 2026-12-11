import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { StatusOverride, type OwnerPlace } from '@hawaleak/types'
import { placeCategory } from '@/lib/categories'
import { Banner, Button, ErrorState, Sheet, Text, useToast } from '@/components/ui'
import { NavRow } from '@/components/owner/NavRow'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useOwnerPlace, useSetStatus } from '@/hooks/useOwner'
import { SAVED_MESSAGE, SAVE_FAILED_MESSAGE } from '@/hooks/useSaveFeedback'
import { displayName, relativeUpdateLabel } from '@/lib/format'
import { haptics } from '@/lib/haptics'
import {
  UNTIL_PRESETS,
  activeOverride,
  overrideLabel,
  overrideUntil,
  type UntilPreset,
} from '@/lib/ownerStatus'
import { useAuthStore } from '@/store/useAuthStore'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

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
  const { colors } = useTheme()
  const router = useRouter()
  const toast = useToast()
  const phone = useAuthStore((s) => s.user?.phone)
  const setStatus = useSetStatus(place.id)
  const [sheet, setSheet] = useState(false)
  const [until, setUntil] = useState<UntilPreset>('threeHours')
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
        haptics.success()
        setSheet(false)
        toast.show(SAVED_MESSAGE)
      },
      onError: () => {
        haptics.error()
        setError(SAVE_FAILED_MESSAGE)
      },
    })
  }

  const statusWord = isOpen ? 'فاتح دلوقتي' : 'مقفول دلوقتي'
  const hint = isOpen ? 'دوس لو هتقفل' : 'دوس لو هتفتح'

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.titleBlock}>
        <Text variant="label" color="ink2">
          مكاني
        </Text>
        <Text variant="largeHeading" accessibilityRole="header">
          {displayName(place)}
        </Text>
      </View>

      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={`${statusWord}، ${hint}`}
        accessibilityState={{ checked: isOpen }}
        onPress={() => {
          haptics.light()
          setError(null)
          setSheet(true)
        }}
        style={[styles.hero, isOpen ? styles.heroOpen : styles.heroClosed]}
      >
        <View style={styles.heroTexts}>
          <View style={styles.heroTitle}>
            <View
              style={[
                styles.heroDot,
                isOpen
                  ? { backgroundColor: colors.open }
                  : { borderWidth: 2, borderColor: colors.closed },
              ]}
            />
            <Text variant="largeHeading" color={isOpen ? 'open' : 'closed'} style={styles.heroStatus}>
              {statusWord}
            </Text>
          </View>
          <Text variant="bodyLarge">{hint}</Text>
        </View>
        <View style={[styles.track, isOpen ? styles.trackOn : styles.trackOff]}>
          <View style={styles.thumb}>
            {isOpen ? <Ionicons name="checkmark" size={18} color={colors.open} /> : null}
          </View>
        </View>
      </Pressable>

      {override ? (
        <Banner
          variant="info"
          message={overrideLabel(override)}
          action={{ label: 'رجّع للمواعيد العادية', onPress: () => send({ status: null }) }}
        />
      ) : null}
      {error && !sheet ? <Banner variant="warning" message={error} /> : null}

      <View>
        <NavRow icon="time-outline" title="المواعيد" onPress={() => go('hours')} />
        <View style={styles.hairline} />
        <NavRow
          icon="call-outline"
          title="الأرقام"
          subtitle={place.phone ?? undefined}
          onPress={() => go('contact')}
        />
        <View style={styles.hairline} />
        <NavRow icon="images-outline" title="الصور" onPress={() => go('photos')} />
        <View style={styles.hairline} />
        <NavRow
          icon="restaurant-outline"
          title="بيقدّم إيه / التوصيل"
          subtitle={place.offerings ?? undefined}
          onPress={() => go('details')}
        />
        {placeCategory(place).supportsDoctors ? (
          <>
            <View style={styles.hairline} />
            <NavRow icon="medkit-outline" title="الدكاترة" onPress={() => go('doctors')} />
          </>
        ) : null}
      </View>

      <Text variant="caption" color="ink2" style={styles.updated}>
        آخر تحديث: {relativeUpdateLabel(place.updatedAt)}
      </Text>
      <Button
        label="ضيف مكان تاني بكارت"
        variant="plain"
        icon="card-outline"
        onPress={() =>
          router.push({ pathname: '/owner/start', params: { mode: 'claim', phone: phone ?? '' } })
        }
      />

      <Sheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title={isOpen ? 'مقفول لحد إمتى؟' : 'فاتح لحد إمتى؟'}
      >
        <View style={styles.presets}>
          {UNTIL_PRESETS.map((p) => {
            const selected = p.key === until
            return (
              <Pressable
                key={p.key}
                accessibilityRole="radio"
                accessibilityLabel={p.label}
                accessibilityState={{ selected }}
                onPress={() => {
                  haptics.selection()
                  setUntil(p.key)
                }}
                style={[styles.preset, selected && styles.presetSelected]}
              >
                <Text variant="bodyLarge" color={selected ? 'brandText' : 'ink'} style={styles.presetText}>
                  {p.label}
                </Text>
                {selected ? <Ionicons name="checkmark" size={22} color={colors.brandText} /> : null}
              </Pressable>
            )
          })}
        </View>
        {error ? <Banner variant="warning" message={error} /> : null}
        <Button
          label="تمام"
          size="lg"
          fullWidth
          loading={setStatus.isPending}
          onPress={() =>
            send({
              status: isOpen ? StatusOverride.CLOSED : StatusOverride.OPEN,
              until: overrideUntil(until),
            })
          }
        />
      </Sheet>
    </ScrollView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    pad: { padding: space.xl },
    content: { padding: space.xl, gap: space.xl, paddingBottom: space.xxxl },
    titleBlock: { gap: 2 },
    hero: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.lg,
      padding: space.xl,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
    heroOpen: { backgroundColor: t.colors.openSoft },
    heroClosed: { backgroundColor: t.colors.surface2 },
    heroTexts: { flex: 1, gap: 2 },
    heroTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    heroStatus: { flexShrink: 1 },
    heroDot: { width: 12, height: 12, borderRadius: 6 },
    track: {
      width: 64,
      height: 36,
      borderRadius: radius.pill,
      padding: space.xs,
      justifyContent: 'center',
      direction: 'ltr',
    },
    trackOn: { backgroundColor: t.colors.open, alignItems: 'flex-end' },
    trackOff: { backgroundColor: t.colors.surface3, alignItems: 'flex-start' },
    thumb: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: t.colors.onBrand,
      alignItems: 'center',
      justifyContent: 'center',
      ...t.elevation.card,
    },
    hairline: { height: StyleSheet.hairlineWidth, backgroundColor: t.colors.separator },
    updated: { textAlign: 'center' },
    presets: { gap: space.sm, paddingBottom: space.md },
    preset: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 56,
      paddingHorizontal: space.lg,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: t.colors.separator,
      backgroundColor: t.colors.surface,
    },
    presetSelected: { borderWidth: 2, borderColor: t.colors.brandText, backgroundColor: t.colors.brandSoft },
    presetText: { flex: 1 },
  })
