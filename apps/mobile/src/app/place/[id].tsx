import { useEffect, useMemo, useState } from 'react'
import {
  I18nManager,
  Image,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { Ionicons } from '@expo/vector-icons'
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
import { PlaceCover } from '@/components/places/PlaceCover'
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
  cairoDay,
  displayName,
  formatDistance,
  relativeUpdateLabel,
  statusHeadline,
} from '@/lib/format'
import { WEEK, dayHoursLabel } from '@/lib/hoursForm'
import { isImageUrl } from '@/lib/media'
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

const backIcon = () => (I18nManager.isRTL ? 'chevron-forward' : 'chevron-back')

/** The place profile: cover, the open/closed answer, hours and facts, and a sticky action bar. */
export default function PlaceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const { data: place, isLoading, isError, refetch } = usePlace(id)

  if (!place) {
    return (
      <View style={styles.screen}>
        <ScreenSafeArea>
          <View style={styles.stateBar}>
            <IconButton
              icon={backIcon()}
              iconSize={24}
              accessibilityLabel="رجوع"
              onPress={() => router.back()}
            />
          </View>
          {isLoading ? (
            <PlaceSkeleton />
          ) : (
            <View style={styles.statePad}>
              {isError ? (
                <ErrorState onRetry={refetch} title="تعذر تحميل المكان" />
              ) : (
                <EmptyState
                  title="المكان غير موجود"
                  icon="help-circle-outline"
                  action={{ label: 'رجوع', onPress: () => router.back() }}
                />
              )}
            </View>
          )}
        </ScreenSafeArea>
      </View>
    )
  }

  return <PlaceProfile place={place} />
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
  const save = useSavePlace()
  const saved = useSavedStore((s) => !!s.saved[place.id])
  const category = placeCategory(place)
  const colorKey = category.colorKey
  const accent = useCategoryAccent(colorKey)
  const whatsappNumber = place.whatsapp || place.phone
  const categories = useCategories()
  const chips = useMemo(
    () => detailChips(place, definitionsFor(categories, category.id)),
    [place, categories, category.id],
  )
  const [menuOpen, setMenuOpen] = useState(false)
  // One view per visit: this component mounts only once the place has loaded.
  useEffect(() => {
    trackEvent('PLACE_VIEW', { placeId: place.id })
  }, [place.id])
  const address = place.addressAr || place.address || place.district
  const access = useMemo(() => accessRows(place), [place])
  const offerings = place.offerings?.trim()
  const name = displayName(place)
  const hasPhoto = !!place.coverImage
  const onToggleSave = () => save.mutate({ id: place.id, on: !saved })
  const saveLabel = saved ? 'إزالة من المحفوظات' : 'حفظ'

  // Collapsing header: the solid top bar fades in as the cover scrolls away.
  const barTop = insets.top + BAR_HEIGHT
  const scrollY = useSharedValue(0)
  const coverHeight = useSharedValue(COVER_FALLBACK)
  const [barOn, setBarOn] = useState(false)
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y
    const on = e.contentOffset.y >= coverHeight.value - barTop
    runOnJS(setBarOn)(on)
  })
  const barStyle = useAnimatedStyle(() => {
    const end = coverHeight.value - barTop
    if (reduced) return { opacity: scrollY.value >= end ? 1 : 0 }
    return {
      opacity: interpolate(
        scrollY.value,
        [end - FADE_DISTANCE, end],
        [0, 1],
        Extrapolation.CLAMP,
      ),
    }
  })
  const onCoverLayout = (e: LayoutChangeEvent) => {
    coverHeight.value = e.nativeEvent.layout.height
  }

  // Card-to-page fallback (a shared element transition is not shipped, see the
  // report): the page content rises under the cover. Nothing under Reduce Motion.
  // translateY only, never opacity: the body must stay visible if this never runs.
  const enter = useSharedValue(reduced ? 1 : 0)
  useEffect(() => {
    if (!reduced) enter.value = withTiming(1, timing('gentle', 'enter'))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount
  }, [])
  const enterStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - enter.value) * ENTER_OFFSET }],
  }))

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
            categoryWord={category.nameAr}
          >
            <View
              pointerEvents="box-none"
              style={[styles.coverButtons, { paddingTop: insets.top + space.sm }]}
            >
              <IconButton
                icon={backIcon()}
                iconSize={24}
                variant={hasPhoto ? 'media' : 'default'}
                style={hasPhoto ? undefined : styles.disc}
                accessibilityLabel="رجوع"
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
                {category.nameAr}
              </AppText>
            </View>
            <AppText variant="largeHeading" accessibilityRole="header">
              {name}
            </AppText>
          </View>

          <StatusBlock place={place} />

          <View style={styles.section}>
            <SectionHeader title="المواعيد" />
            <HoursSection place={place} />
          </View>

          {chips.length > 0 ? (
            <View style={styles.section}>
              <SectionHeader
                title={category.slug === 'pharmacy' ? 'الخدمات' : 'تفاصيل'}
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
              <SectionHeader title="بيقدّم" />
              <AppText variant="body" color="ink2">
                {offerings}
              </AppText>
            </View>
          ) : null}

          {place.menuUrl ? (
            <View style={styles.section}>
              <SectionHeader title="المنيو" />
              <Surface variant="card" radius={radius.lg} style={styles.menuCard}>
                {isImageUrl(place.menuUrl) ? (
                  <ListRow
                    leading={<Thumbnail uri={place.menuUrl} size={56} />}
                    title="المنيو"
                    subtitle="اضغط لعرض المنيو"
                    chevron
                    accessibilityLabel="فتح المنيو"
                    onPress={() => setMenuOpen(true)}
                  />
                ) : (
                  <ListRow
                    icon="open-outline"
                    colorKey={colorKey}
                    title="افتح المنيو"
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
                    accessibilityLabel="إغلاق"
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
              <SectionHeader title="إزاي توصل" />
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
              <SectionHeader title="العنوان" />
              <View style={styles.bleed}>
                <ListRow
                  icon="location-outline"
                  colorKey={colorKey}
                  title={address}
                  chevron
                  accessibilityLabel={`الاتجاهات إلى ${address}`}
                  onPress={() => openDirections(place)}
                />
              </View>
            </View>
          ) : null}

          <ClaimThisPlace place={place} />

          <AppText variant="caption" color="ink2">
            آخر تحديث: {relativeUpdateLabel(place.updatedAt)}
          </AppText>
        </Animated.View>
      </Animated.ScrollView>

      <Animated.View
        testID="place-top-bar"
        pointerEvents={barOn ? 'auto' : 'none'}
        accessibilityElementsHidden={!barOn}
        importantForAccessibility={barOn ? 'auto' : 'no-hide-descendants'}
        style={[
          styles.topBar,
          { paddingTop: insets.top, height: barTop },
          barStyle,
        ]}
      >
        <IconButton
          icon={backIcon()}
          iconSize={24}
          accessibilityLabel="رجوع"
          onPress={() => router.back()}
        />
        <AppText
          variant="sectionHeading"
          numberOfLines={1}
          style={styles.barTitle}
        >
          {name}
        </AppText>
        <SaveButton
          saved={saved}
          accessibilityLabel={saveLabel}
          onToggle={onToggleSave}
        />
      </Animated.View>

      <View
        testID="place-action-bar"
        style={[
          styles.actionBar,
          { paddingBottom: Math.max(insets.bottom, space.md) },
        ]}
      >
        {place.phone ? (
          <Button
            label="اتصل"
            icon="call"
            style={styles.primaryAction}
            accessibilityLabel={`اتصال بـ ${name}`}
            onPress={() => callPlace(place.phone!, place.id)}
          />
        ) : null}
        {whatsappNumber ? (
          <Button
            label="واتساب"
            variant="secondary"
            style={styles.secondaryAction}
            onPress={() => whatsappPlace(whatsappNumber, place.id)}
          />
        ) : null}
        <Button
          label="الاتجاهات"
          variant="secondary"
          style={styles.secondaryAction}
          onPress={() => openDirections(place)}
        />
      </View>
    </View>
  )
}

const STATUS_COLOR: Record<string, TextColor> = {
  open: 'open',
  closingSoon: 'closingSoon',
  closed: 'closed',
}

/** Between hairlines: status dot and words in the status colour, today's line under it, the distance numeral at the end. */
function StatusBlock({ place }: { place: PublicPlace }) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { headline, caption, tone } = statusHeadline(place.openStatus)
  const textColor = STATUS_COLOR[tone] ?? 'closed'
  const color = colors[textColor]
  const distance =
    place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const parts = distance?.match(/^(\S+)\s+(.+)$/)
  return (
    <View
      accessible
      accessibilityLabel={[headline, caption, distance ? `حوالي ${distance}` : null]
        .filter(Boolean)
        .join('، ')}
      style={styles.status}
    >
      <View
        style={[
          styles.dot,
          tone === 'closed' || tone === 'unknown'
            ? { borderWidth: 2, borderColor: color }
            : { backgroundColor: color },
        ]}
      />
      <View style={styles.statusTexts}>
        <AppText variant="sectionHeading" color={textColor}>
          {headline}
        </AppText>
        {caption ? (
          <AppText variant="bodySmall" color="ink2">
            {caption}
          </AppText>
        ) : null}
      </View>
      {parts ? (
        <Numeral size="lg" value={parts[1]} unit={parts[2]} />
      ) : distance ? (
        <AppText variant="label" color="ink2">
          {distance}
        </AppText>
      ) : null}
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
 * The "تفاصيل" list: 24 h and delivery (shared columns), then the category's
 * fields with a public value (see attributeChips).
 */
function detailChips(place: PublicPlace, definitions: AttributeDefinition[]): string[] {
  return [
    place.isOpen24Hours ? '24 ساعة' : null,
    place.hasDelivery ? 'بيوصّل' : null,
    ...attributeChips(definitions, place.attributes),
  ].filter((c): c is string => !!c)
}

/** Today (highlighted) and tomorrow; "كل أيام الأسبوع" expands the whole week. */
function HoursSection({ place }: { place: PublicPlace }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const [expanded, setExpanded] = useState(false)
  const today = cairoDay(new Date()).weekday
  const tomorrow = (today + 1) % 7

  if (place.hours.length === 0) {
    return (
      <View style={styles.hour}>
        <AppText variant="body" style={styles.factLabel}>
          المواعيد غير متاحة
        </AppText>
        {place.openHours ? (
          <AppText variant="body" color="ink2">
            {place.openHours}
          </AppText>
        ) : null}
      </View>
    )
  }

  const dayLabel = (day: number, label: string) =>
    day === today
      ? `النهارده (${label})`
      : day === tomorrow
        ? `بكره (${label})`
        : label
  // Compact view: today first, then tomorrow. Expanded: the whole week.
  const ordered = expanded
    ? WEEK
    : [today, tomorrow].flatMap((d) => WEEK.filter((w) => w.day === d))

  return (
    <View>
      {ordered.map(({ day, label }, i) => {
        const hours = dayHoursLabel(place.hours, day)
        const closed = hours === 'مقفول'
        return (
          <View key={day} style={[styles.hour, i > 0 && styles.rule]}>
            <AppText
              variant={day === today ? 'headline' : 'body'}
              style={styles.factLabel}
            >
              {dayLabel(day, label)}
            </AppText>
            <AppText
              variant={day === today ? 'headline' : 'body'}
              color={closed ? 'ink3' : 'ink'}
            >
              {hours}
            </AppText>
          </View>
        )
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((v) => !v)}
        style={styles.expand}
      >
        <AppText variant="label" color="brandText">
          {expanded ? 'إخفاء' : 'كل أيام الأسبوع'}
        </AppText>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={colors.brandText}
        />
      </Pressable>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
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
    status: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 72,
      paddingVertical: space.md,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: t.colors.separator,
    },
    dot: { width: 12, height: 12, borderRadius: radius.pill },
    statusTexts: { flex: 1, gap: space.hair },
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
    hour: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 44,
      paddingVertical: space.sm,
    },
    rule: { borderTopWidth: 1, borderTopColor: t.colors.separator },
    expand: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: space.xs,
      minHeight: 44,
    },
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
