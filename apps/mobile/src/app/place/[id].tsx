import { useEffect, useMemo, useState } from 'react'
import {
  Image,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLocalSearchParams, useRouter } from 'expo-router'
import type { AttributeDefinition, PublicPlace } from '@hawaleak/types'
import {
  AppText,
  Button,
  CategoryIcon,
  useCategoryAccent,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  ListSection,
  Numeral,
  SaveButton,
  SectionHeader,
  Skeleton,
  Surface,
  Thumbnail,
  type TextColor,
} from '@/components/ui'
import { worldFor } from '@/components/worlds/registry'
import { usePlaceView } from '@/components/places/usePlaceView'
import { useCollapsingHeader } from '@/components/places/useCollapsingHeader'
import { StatusBlock } from '@/components/places/StatusBlock'
import { PlaceTopBar } from '@/components/places/PlaceTopBar'
import { PlaceCover } from '@/components/places/PlaceCover'
import { HoursSection } from '@/components/places/HoursSection'
import { PlaceDoctors } from '@/components/doctors/PlaceDoctors'
import { ClaimThisPlace } from '@/components/owner/ClaimThisPlace'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { usePlace } from '@/hooks/usePlaces'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { useSavedStore } from '@/store/useSavedStore'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { trackEvent } from '@/lib/usage'
import { accessRows } from '@/lib/accessInfo'
import { openDirections } from '@/lib/directions'
import { attributeChips, definitionsFor, placeCategory } from '@/lib/categories'
import { useCategories } from '@/hooks/useCategories'
import {
  displayName,
  distanceParts, formatDistance,
  relativeUpdateLabel,
  statusHeadline,
} from '@/lib/format'
import { isImageUrl } from '@/lib/media'
import { usePlaceStrings } from '@/i18n/place'
import {
  DARK,
  radius,
  space,
  useMotion,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'

/** Height of the collapsed top bar below the status bar. */
const BAR_HEIGHT = 56
/** Resting offset of the content before it eases in. */
const ENTER_OFFSET = 12
/** Fallback cover height until the cover has been measured (the typographic one). */
const COVER_FALLBACK = 232
/** Scroll distance over which the top bar fades in. */
const FADE_DISTANCE = 48

/** `?from=` carries a category slug; the first release used the plural for restaurants. */
const fromSlug = (from: string | undefined) => (from === 'restaurants' ? 'restaurant' : from)

/**
 * The place page. Which page it is comes from the world registry: a world
 * with its own `Profile` draws its place, every other category gets the shared
 * profile. A list opens this route with `?from=<slug>` so the loading and
 * error states already render inside that world's `Frame` (a restaurant's
 * Ember, for one) and the user sees no flash of another look on the way in.
 */
export default function PlaceDetailScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>()
  const { data: place, isLoading, isError, refetch } = usePlace(id)

  if (!place) {
    const Frame = from ? worldFor({ slug: fromSlug(from)! }).Frame : undefined
    const state = <PlaceState loading={isLoading} error={isError} onRetry={refetch} framed={!!Frame} />
    return Frame ? <Frame>{state}</Frame> : state
  }
  const Profile = worldFor(placeCategory(place)).Profile ?? PlaceProfile
  return <Profile place={place} />
}

/** Skeleton, error or "not found", with a back button. `framed`: sits on its world's own canvas. */
function PlaceState({
  loading,
  error,
  onRetry,
  framed,
}: {
  loading: boolean
  error: boolean
  onRetry: () => void
  framed: boolean
}) {
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const t = usePlaceStrings()
  const { isRTL } = useLocale()
  const backIcon = isRTL ? 'chevron-forward' : 'chevron-back'
  return (
    <View style={framed ? styles.fill : styles.screen}>
      <ScreenSafeArea>
        <View style={styles.stateBar}>
          <IconButton
            icon={backIcon}
            iconSize={24}
            accessibilityLabel={t.back}
            onPress={() => router.back()}
          />
        </View>
        {loading ? (
          <PlaceSkeleton />
        ) : (
          <View style={styles.statePad}>
            {error ? (
              <ErrorState onRetry={onRetry} title={t.loadErrorTitle} />
            ) : (
              <EmptyState
                title={t.placeNotFound}
                icon="help-circle-outline"
                action={{ label: t.back, onPress: () => router.back() }}
              />
            )}
          </View>
        )}
      </ScreenSafeArea>
    </View>
  )
}

function PlaceSkeleton() {
  const styles = useThemedStyles(makeStyles)
  return (
    <View testID="place-skeleton" style={styles.skeleton}>
      <Skeleton height={COVER_FALLBACK - 56} radius={radius.lg} />
      <Skeleton width="30%" height={14} />
      <Skeleton width="65%" height={28} />
      <Skeleton height={72} radius={radius.md} />
      <Skeleton height={160} radius={radius.md} />
    </View>
  )
}

function PlaceProfile({ place }: { place: PublicPlace }) {
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const { reduced, timing } = useMotion()
  const t = usePlaceStrings()
  const { locale, isRTL } = useLocale()
  const backIcon = isRTL ? 'chevron-forward' : 'chevron-back'
  const save = useSavePlace()
  const saved = useSavedStore((s) => !!s.saved[place.id])
  const category = placeCategory(place)
  const categoryLabel = locale === 'en' ? category.nameEn || category.nameAr : category.nameAr
  const colorKey = category.colorKey
  const accent = useCategoryAccent(colorKey)
  const whatsappNumber = place.whatsapp || place.phone
  const categories = useCategories()
  const chips = useMemo(
    () => detailChips(place, definitionsFor(categories, category.id), t),
    [place, categories, category.id, t],
  )
  const [menuOpen, setMenuOpen] = useState(false)
  usePlaceView(place.id)
  const address = place.addressAr || place.address || place.district
  const access = useMemo(() => accessRows(place), [place])
  const offerings = place.offerings?.trim()
  const name = displayName(place)
  const hasPhoto = !!place.coverImage
  const onToggleSave = () => save.mutate({ id: place.id, on: !saved })
  const saveLabel = saved ? t.removeFromSaved : t.save

  // Collapsing header: the solid top bar fades in as the cover scrolls away.
  const [coverHeight, setCoverHeight] = useState(COVER_FALLBACK)
  const { onScroll, barOn, barStyle, barTop, enterStyle } = useCollapsingHeader((bar) => coverHeight - bar)
  const onCoverLayout = (e: LayoutChangeEvent) => setCoverHeight(e.nativeEvent.layout.height)

  return (
    <View style={styles.screen}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View onLayout={onCoverLayout}>
          <PlaceCover
            imageUrl={place.coverImage}
            colorKey={colorKey}
            icon={category.icon}
            categoryWord={categoryLabel}
          >
            <View
              pointerEvents="box-none"
              style={[styles.coverButtons, { paddingTop: insets.top + space.sm }]}
            >
              <IconButton
                icon={backIcon}
                iconSize={24}
                variant={hasPhoto ? 'media' : 'default'}
                style={hasPhoto ? undefined : styles.disc}
                accessibilityLabel={t.back}
                onPress={() => router.back()}
              />
              <View style={hasPhoto ? undefined : styles.disc}>
                <SaveButton
                  saved={saved}
                  variant={hasPhoto ? 'media' : 'plain'}
                  accessibilityLabel={saveLabel}
                  onToggle={onToggleSave}
                />
              </View>
            </View>
          </PlaceCover>
        </View>

        <Animated.View testID="place-body" style={[styles.body, enterStyle]}>
          <View style={styles.head}>
            <View style={styles.kicker}>
              <View style={[styles.kickerDot, { backgroundColor: accent.fg }]} />
              <AppText variant="label" color="ink2">
                {categoryLabel}
              </AppText>
            </View>
            <AppText variant="largeHeading" accessibilityRole="header">
              {name}
            </AppText>
          </View>

          <StatusBlock place={place} />

          <View style={styles.section}>
            <SectionHeader title={t.hoursSection} />
            <HoursSection place={place} />
          </View>

          {chips.length > 0 ? (
            <View style={styles.section}>
              <SectionHeader
                title={category.slug === 'pharmacy' ? t.servicesSection : t.detailsSection}
              />
              <View>
                {chips.map((c, i) => (
                  <FactRow key={c} label={c} colorKey={colorKey} first={i === 0} />
                ))}
              </View>
            </View>
          ) : null}

          {offerings ? (
            <View style={styles.section}>
              <SectionHeader title={t.offersHeading} />
              <AppText variant="body" color="ink2">
                {offerings}
              </AppText>
            </View>
          ) : null}

          {place.menuUrl ? (
            <View style={styles.section}>
              <SectionHeader title={t.menuHeading} />
              <Surface variant="card" radius={radius.lg} style={styles.menuCard}>
                {isImageUrl(place.menuUrl) ? (
                  <ListRow
                    leading={<Thumbnail uri={place.menuUrl} size={56} />}
                    title={t.menuHeading}
                    subtitle={t.tapToViewMenu}
                    chevron
                    accessibilityLabel={t.openMenuA11y}
                    onPress={() => setMenuOpen(true)}
                  />
                ) : (
                  <ListRow
                    icon="open-outline"
                    colorKey={colorKey}
                    title={t.openMenuButton}
                    chevron
                    onPress={() => Linking.openURL(place.menuUrl!)}
                  />
                )}
              </Surface>
              {isImageUrl(place.menuUrl) ? (
                <Modal
                  visible={menuOpen}
                  transparent
                  animationType="fade"
                  onRequestClose={() => setMenuOpen(false)}
                >
                  <Pressable
                    style={styles.menuBackdrop}
                    onPress={() => setMenuOpen(false)}
                    accessibilityRole="button"
                    accessibilityLabel={t.close}
                  >
                    <Image
                      source={{ uri: place.menuUrl }}
                      style={styles.menuFull}
                      resizeMode="contain"
                    />
                  </Pressable>
                </Modal>
              ) : null}
            </View>
          ) : null}

          {category.supportsDoctors ? (
            <PlaceDoctors placeId={place.id} />
          ) : null}

          {access.length > 0 ? (
            <View style={styles.section} testID="place-access">
              <SectionHeader title={t.howToReach} />
              <View style={styles.bleed}>
                {access.map((r) => (
                  <ListRow
                    key={r.key}
                    icon={r.icon}
                    colorKey={colorKey}
                    title={r.text}
                    subtitle={r.label}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {address ? (
            <View style={styles.section}>
              <SectionHeader title={t.addressLabel} />
              <View style={styles.bleed}>
                <ListRow
                  icon="location-outline"
                  colorKey={colorKey}
                  title={address}
                  chevron
                  accessibilityLabel={t.directionsTo({ address })}
                  onPress={() => openDirections(place)}
                />
              </View>
            </View>
          ) : null}

          <ClaimThisPlace place={place} />

          <AppText variant="caption" color="ink2">
            {t.lastUpdated({ label: relativeUpdateLabel(place.updatedAt) })}
          </AppText>
        </Animated.View>
      </Animated.ScrollView>

      <PlaceTopBar
        name={name}
        saved={saved}
        onToggleSave={onToggleSave}
        visible={barOn}
        barStyle={barStyle}
        top={insets.top}
        height={barTop}
      />

      <View
        testID="place-action-bar"
        style={[
          styles.actionBar,
          { paddingBottom: Math.max(insets.bottom, space.md) },
        ]}
      >
        {place.phone ? (
          <Button
            label={t.call}
            icon="call"
            style={styles.primaryAction}
            accessibilityLabel={t.callPlaceA11y({ name })}
            onPress={() => callPlace(place.phone!, place.id)}
          />
        ) : null}
        {whatsappNumber ? (
          <Button
            label={t.whatsapp}
            variant="secondary"
            style={styles.secondaryAction}
            onPress={() => whatsappPlace(whatsappNumber, place.id)}
          />
        ) : null}
        <Button
          label={t.directions}
          variant="secondary"
          style={styles.secondaryAction}
          onPress={() => openDirections(place)}
        />
      </View>
    </View>
  )
}


/**
 * One attribute: a tinted check disc in the category colour and the label.
 * Values of the form "label: value" show the value at the end.
 */
function FactRow({
  label,
  colorKey,
  first,
}: {
  label: string
  colorKey: string
  first: boolean
}) {
  const styles = useThemedStyles(makeStyles)
  const at = label.indexOf(': ')
  const title = at > 0 ? label.slice(0, at) : label
  const value = at > 0 ? label.slice(at + 2) : null
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.fact, !first && styles.rule]}
    >
      <CategoryIcon icon="checkmark" colorKey={colorKey} size={28} />
      <AppText variant="body" style={styles.factLabel}>
        {title}
      </AppText>
      {value ? (
        <AppText variant="body" color="ink2" style={styles.factValue}>
          {value}
        </AppText>
      ) : null}
    </View>
  )
}

/**
 * The details list: 24 h and delivery (shared columns), then the category's
 * fields with a public value (see attributeChips).
 */
function detailChips(
  place: PublicPlace,
  definitions: AttributeDefinition[],
  t: Pick<ReturnType<typeof usePlaceStrings>, 'open24Hours' | 'delivers'>,
): string[] {
  return [
    place.isOpen24Hours ? t.open24Hours : null,
    place.hasDelivery ? t.delivers : null,
    ...attributeChips(definitions, place.attributes),
  ].filter((c): c is string => !!c)
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    fill: { flex: 1 },
    content: { paddingBottom: space.huge },
    stateBar: { paddingHorizontal: space.lg, paddingVertical: space.sm },
    statePad: { paddingHorizontal: space.lg },
    skeleton: { padding: space.lg, gap: space.lg },
    coverButtons: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      paddingHorizontal: space.lg,
    },
    disc: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
    },
    topBar: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.lg,
      backgroundColor: t.colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: t.colors.separator,
    },
    barTitle: { flex: 1 },
    body: { padding: space.lg, gap: space.xxl },
    head: { alignItems: 'flex-start', gap: space.xs },
    kicker: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    kickerDot: { width: 8, height: 8, borderRadius: radius.pill },
    section: { gap: space.md },
    fact: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 48,
      paddingVertical: space.sm,
    },
    factLabel: { flex: 1 },
    factValue: { flexShrink: 1, maxWidth: '50%' },
    rule: { borderTopWidth: 1, borderTopColor: t.colors.separator },
    bleed: { marginHorizontal: -space.lg },
    menuCard: { overflow: 'hidden' },
    menuBackdrop: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: DARK.colors.canvas,
    },
    menuFull: { width: '100%', height: '100%' },
    actionBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingTop: space.md,
      paddingHorizontal: space.lg,
      backgroundColor: t.colors.surface,
      borderTopWidth: 1,
      borderTopColor: t.colors.separator,
      ...t.elevation.raised,
      shadowOffset: { width: 0, height: -4 },
    },
    primaryAction: { flex: 2, paddingHorizontal: space.md },
    secondaryAction: { flex: 1, paddingHorizontal: space.sm },
  })
