import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { StatusOverride, type OwnerPlace } from '@hawaleak/types'
import { placeCategory } from '@/lib/categories'
import { Banner, Button, ErrorState, Sheet, Text, useToast } from '@/components/ui'
import { NavRow } from '@/components/owner/NavRow'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useOwnerPlace, useSetStatus } from '@/hooks/useOwner'
import { saveErrorMessage } from '@/lib/saveError'
import { displayName, relativeUpdateLabel } from '@/lib/format'
import { haptics } from '@/lib/haptics'
import {
  untilPresets,
  activeOverride,
  overrideLabel,
  overrideUntil,
  type UntilPreset,
} from '@/lib/ownerStatus'
import { useAuthStore } from '@/store/useAuthStore'
import { useOwnerStrings } from '@/i18n/owner'
import { useUiStrings } from '@/i18n/ui'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** "My place": the big open/closed toggle first, then what the owner can change. */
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
  const t = useOwnerStrings()
  const ui = useUiStrings()
  const phone = useAuthStore((s) => s.user?.phone)
  const setStatus = useSetStatus(place.id)
  const [sheet, setSheet] = useState(false)
  const [tapped, setTapped] = useState<UntilPreset | null>(null)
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
        toast.show(ui.savedToast)
      },
      onError: (e) => {
        haptics.error()
        setError(saveErrorMessage(e, { draftKept: false }))
      },
    })
  }

  const statusWord = isOpen ? t.placeHome.openNow : t.placeHome.closedNow
  const hint = isOpen ? t.placeHome.tapToClose : t.placeHome.tapToOpen

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.titleBlock}>
        <Text variant="label" color="ink2">
          {t.common.myPlace}
        </Text>
        <Text variant="largeHeading" accessibilityRole="header">
          {displayName(place)}
        </Text>
      </View>

      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={t.placeHome.switchA11y({ status: statusWord, hint })}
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
          action={{ label: t.placeHome.restoreRegularHours, onPress: () => send({ status: null }) }}
        />
      ) : null}
      {error && !sheet ? <Banner variant="warning" message={error} /> : null}

      <View>
        <NavRow icon="time-outline" title={t.placeHome.hoursRow} onPress={() => go('hours')} />
        <View style={styles.hairline} />
        <NavRow
          icon="call-outline"
          title={t.placeHome.contactRow}
          subtitle={place.phone ?? undefined}
          onPress={() => go('contact')}
        />
        <View style={styles.hairline} />
        <NavRow icon="images-outline" title={t.placeHome.photosRow} onPress={() => go('photos')} />
        <View style={styles.hairline} />
        <NavRow
          icon="restaurant-outline"
          title={t.placeHome.detailsRow}
          subtitle={place.offerings ?? undefined}
          onPress={() => go('details')}
        />
        {placeCategory(place).supportsDoctors ? (
          <>
            <View style={styles.hairline} />
            <NavRow icon="medkit-outline" title={t.placeHome.doctorsRow} onPress={() => go('doctors')} />
          </>
        ) : null}
      </View>

      <Text variant="caption" color="ink2" style={styles.updated}>
        {t.common.lastUpdated({ label: relativeUpdateLabel(place.updatedAt) })}
      </Text>
      <Button
        label={t.index.addAnotherWithCard}
        variant="plain"
        icon="card-outline"
        onPress={() =>
          router.push({ pathname: '/owner/start', params: { mode: 'claim', phone: phone ?? '' } })
        }
      />

      <Sheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title={isOpen ? t.placeHome.closeUntilSheetTitle : t.placeHome.openUntilSheetTitle}
      >
        <View style={styles.presets}>
          {untilPresets().map((p) => (
            <Pressable
              key={p.key}
              accessibilityRole="button"
              accessibilityLabel={p.label}
              disabled={setStatus.isPending}
              onPress={() => {
                haptics.selection()
                setTapped(p.key)
                send({
                  status: isOpen ? StatusOverride.CLOSED : StatusOverride.OPEN,
                  until: overrideUntil(p.key),
                })
              }}
              style={styles.preset}
            >
              <Text variant="bodyLarge" style={styles.presetText}>
                {p.label}
              </Text>
              {setStatus.isPending && tapped === p.key ? (
                <ActivityIndicator color={colors.brandText} />
              ) : null}
            </Pressable>
          ))}
        </View>
        {error ? <Banner variant="warning" message={error} /> : null}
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
      backgroundColor: t.colors.knob,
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
    presetText: { flex: 1 },
  })
