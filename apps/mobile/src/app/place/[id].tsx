import { useMemo, useState } from 'react'
import {
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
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
  SectionHeader,
  Skeleton,
  Thumbnail,
} from '@/components/ui'
import { PlaceDoctors } from '@/components/doctors/PlaceDoctors'
import { ClaimThisPlace } from '@/components/owner/ClaimThisPlace'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { usePlace } from '@/hooks/usePlaces'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { useSavedStore } from '@/store/useSavedStore'
import { callPlace, whatsappPlace } from '@/lib/contact'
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
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'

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
              icon="chevron-forward"
              iconSize={24}
              size={40}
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
      <Skeleton height={200} radius={radius.md} />
      <Skeleton width="30%" height={14} />
      <Skeleton width="65%" height={26} />
      <Skeleton height={64} radius={radius.md} />
      <Skeleton height={160} radius={radius.md} />
    </View>
  )
}

function PlaceProfile({ place }: { place: PublicPlace }) {
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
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
  const address = place.addressAr || place.address || place.district
  const offerings = place.offerings?.trim()

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.cover}>
          {place.coverImage ? (
            <Image
              source={{ uri: place.coverImage }}
              style={styles.coverImage}
            />
          ) : (
            <View style={[styles.coverImage, styles.coverEmpty]}>
              <CategoryIcon
                icon={category.icon}
                colorKey={colorKey}
                size={72}
              />
            </View>
          )}
          <ScreenSafeArea style={styles.coverButtons} pointerEvents="box-none">
            <IconButton
              icon="chevron-forward"
              iconSize={24}
              size={40}
              accessibilityLabel="رجوع"
              onPress={() => router.back()}
            />
            <IconButton
              icon={saved ? 'bookmark' : 'bookmark-outline'}
              size={40}
              color={saved ? colors.brandText : undefined}
              accessibilityLabel={saved ? 'إزالة من المحفوظات' : 'حفظ'}
              onPress={() => save.mutate({ id: place.id, on: !saved })}
            />
          </ScreenSafeArea>
        </View>

        <View style={styles.body}>
          <View style={styles.head}>
            <AppText variant="caption" style={{ color: accent.fg }}>
              {category.nameAr}
            </AppText>
            <AppText variant="title1" accessibilityRole="header">
              {displayName(place)}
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
              <ListSection>
                {chips.map((c) => (
                  <ListRow
                    key={c}
                    icon="checkmark-circle"
                    colorKey={colorKey}
                    title={c}
                  />
                ))}
              </ListSection>
            </View>
          ) : null}

          {offerings ? (
            <View style={styles.section}>
              <SectionHeader title="بيقدّم" />
              <ListSection>
                <ListRow
                  icon="pricetags-outline"
                  colorKey={colorKey}
                  title="بيقدّم"
                  subtitle={
                    <AppText variant="callout" color="ink2">
                      {offerings}
                    </AppText>
                  }
                />
              </ListSection>
            </View>
          ) : null}

          {place.menuUrl ? (
            <View style={styles.section}>
              <SectionHeader title="المنيو" />
              <ListSection>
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
              </ListSection>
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

          {address ? (
            <View style={styles.section}>
              <SectionHeader title="العنوان" />
              <ListSection>
                <ListRow
                  icon="location-outline"
                  colorKey={colorKey}
                  title={address}
                  chevron
                  accessibilityLabel={`الاتجاهات إلى ${address}`}
                  onPress={() => openDirections(place)}
                />
              </ListSection>
            </View>
          ) : null}

          <ClaimThisPlace place={place} />

          <AppText variant="caption" color="ink2">
            آخر تحديث: {relativeUpdateLabel(place.updatedAt)}
          </AppText>
        </View>
      </ScrollView>

      <View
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
            accessibilityLabel={`اتصال بـ ${displayName(place)}`}
            onPress={() => callPlace(place.phone!)}
          />
        ) : null}
        {whatsappNumber ? (
          <Button
            label="واتساب"
            variant="secondary"
            style={styles.secondaryAction}
            onPress={() => whatsappPlace(whatsappNumber)}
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

/** "فاتح دلوقتي" and until when, on a soft status colour; distance at the end. */
function StatusBlock({ place }: { place: PublicPlace }) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const { headline, caption, tone } = statusHeadline(place.openStatus)
  const fill =
    tone === 'open'
      ? colors.openSoft
      : tone === 'closingSoon'
        ? colors.closingSoonSoft
        : colors.surface2
  const color =
    tone === 'open'
      ? colors.open
      : tone === 'closingSoon'
        ? colors.closingSoon
        : colors.closed
  const distance =
    place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  return (
    <View
      accessible
      accessibilityLabel={[headline, caption, distance]
        .filter(Boolean)
        .join('، ')}
      style={[styles.status, { backgroundColor: fill }]}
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
        <AppText variant="headline" style={{ color }}>
          {headline}
        </AppText>
        {caption ? (
          <AppText variant="caption" color="ink2">
            {caption}
          </AppText>
        ) : null}
      </View>
      {distance ? (
        <AppText variant="label" color="ink2">
          {distance}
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
  const [expanded, setExpanded] = useState(false)
  const today = cairoDay(new Date()).weekday
  const tomorrow = (today + 1) % 7

  if (place.hours.length === 0) {
    return (
      <ListSection>
        <ListRow
          icon="time-outline"
          title="المواعيد غير متاحة"
          subtitle={place.openHours ?? undefined}
        />
      </ListSection>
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
    <ListSection>
      {ordered.map(({ day, label }) => (
        <View key={day} style={day === today ? styles.today : undefined}>
          <ListRow
            title={dayLabel(day, label)}
            value={dayHoursLabel(place.hours, day)}
          />
        </View>
      ))}
      <ListRow
        title={expanded ? 'إخفاء' : 'كل أيام الأسبوع'}
        icon={expanded ? 'chevron-up' : 'calendar-outline'}
        onPress={() => setExpanded((v) => !v)}
        chevron={!expanded}
      />
    </ListSection>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: { paddingBottom: space.xxl },
    stateBar: { paddingHorizontal: space.lg, paddingVertical: space.sm },
    statePad: { paddingHorizontal: space.lg },
    skeleton: { padding: space.lg, gap: space.lg },
    cover: { height: 200, backgroundColor: t.colors.surface2 },
    coverImage: { width: '100%', height: '100%' },
    coverEmpty: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface2,
    },
    coverButtons: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      flex: 0,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      paddingHorizontal: space.lg,
      marginTop: space.sm,
    },
    body: { padding: space.lg, gap: space.xxl },
    head: { alignItems: 'flex-start', gap: space.xs },
    status: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 64,
      padding: space.md,
      borderRadius: radius.md,
    },
    dot: { width: 12, height: 12, borderRadius: radius.pill },
    statusTexts: { flex: 1, gap: space.hair },
    section: { gap: space.md },
    today: { backgroundColor: t.colors.surface2 },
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
    },
    primaryAction: { flex: 2, paddingHorizontal: space.md },
    secondaryAction: { flex: 1, paddingHorizontal: space.sm },
  })
