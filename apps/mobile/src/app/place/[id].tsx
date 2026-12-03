import { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { PlaceType, type PublicPlace } from '@hawaleak/types'
import { IconButton } from '@/components/ui'
import { OpenStatusLine } from '@/components/places/OpenStatusLine'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { usePlace } from '@/hooks/usePlaces'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { useSavedStore } from '@/store/useSavedStore'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import { CATEGORY_META, categoryKey } from '@/lib/categories'
import {
  cairoDay,
  displayName,
  extraField,
  placeTypeLabel,
  relativeUpdateLabel,
} from '@/lib/format'
import { WEEK, timeLabel } from '@/lib/hoursForm'
import { isImageUrl } from '@/lib/media'
import {
  DARK,
  radius,
  space,
  typeScale,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'

/** Actions first: call / WhatsApp / directions, then the type's facts, hours, address. */
export default function PlaceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const { data: place, isLoading, isError, refetch } = usePlace(id)

  if (!place) {
    return (
      <ScreenSafeArea style={styles.center}>
        {isLoading ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <>
            <Ionicons
              name={isError ? 'cloud-offline-outline' : 'help-circle-outline'}
              size={32}
              color={colors.ink3}
            />
            <Text style={styles.message}>
              {isError ? 'تعذر تحميل المكان' : 'المكان غير موجود'}
            </Text>
            <TouchableOpacity
              style={styles.retry}
              onPress={() => (isError ? refetch() : router.back())}
            >
              <Text style={styles.retryText}>
                {isError ? 'إعادة المحاولة' : 'رجوع'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </ScreenSafeArea>
    )
  }

  return <PlaceProfile place={place} />
}

function PlaceProfile({ place }: { place: PublicPlace }) {
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const save = useSavePlace()
  const saved = useSavedStore((s) => !!s.saved[place.id])
  const accent = colors.category[categoryKey(place.type)]
  const whatsappNumber = place.whatsapp || place.phone
  const chips = useMemo(() => typeChips(place), [place])
  const [menuOpen, setMenuOpen] = useState(false)
  const address = place.addressAr || place.address || place.district

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.cover}>
        {place.coverImage ? (
          <Image source={{ uri: place.coverImage }} style={styles.coverImage} />
        ) : (
          <View
            style={[
              styles.coverImage,
              styles.coverEmpty,
              { backgroundColor: accent.bg },
            ]}
          >
            <Ionicons
              name={CATEGORY_META[place.type].icon}
              size={64}
              color={accent.fg}
            />
          </View>
        )}
        <ScreenSafeArea style={styles.coverButtons} pointerEvents="box-none">
          <IconButton
            variant="media"
            icon="chevron-forward"
            iconSize={24}
            accessibilityLabel="رجوع"
            onPress={() => router.back()}
          />
          <IconButton
            variant="media"
            icon={saved ? 'bookmark' : 'bookmark-outline'}
            color={saved ? DARK.colors.accent : undefined}
            accessibilityLabel={saved ? 'إزالة من المحفوظات' : 'حفظ'}
            onPress={() => save.mutate({ id: place.id, on: !saved })}
          />
        </ScreenSafeArea>
      </View>

      <View style={styles.body}>
        <View style={styles.head}>
          <Text style={styles.name}>{displayName(place)}</Text>
          <Text style={styles.sub}>
            {[placeTypeLabel(place.type), place.district]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <OpenStatusLine status={place.openStatus} large />
        </View>

        <View style={styles.actions}>
          <ActionButton
            icon="call"
            label="اتصال"
            primary
            disabled={!place.phone}
            onPress={() => place.phone && callPlace(place.phone)}
          />
          <ActionButton
            icon="logo-whatsapp"
            label="واتساب"
            disabled={!whatsappNumber}
            onPress={() => whatsappNumber && whatsappPlace(whatsappNumber)}
          />
          <ActionButton
            icon="navigate"
            label="الطريق"
            onPress={() => openDirections(place)}
          />
        </View>

        {chips.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {place.type === PlaceType.PHARMACY ? 'الخدمات' : 'تفاصيل'}
            </Text>
            <View style={styles.chips}>
              {chips.map((c) => (
                <View key={c} style={styles.chip}>
                  <Ionicons name="checkmark" size={14} color={colors.accent} />
                  <Text style={styles.chipText}>{c}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {place.offerings?.trim() ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>بيقدّم</Text>
            <Text style={styles.bodyText}>{place.offerings.trim()}</Text>
          </View>
        ) : null}

        {place.menuUrl ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>المنيو</Text>
            {isImageUrl(place.menuUrl) ? (
              <>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setMenuOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel="فتح المنيو"
                >
                  <Image
                    source={{ uri: place.menuUrl }}
                    style={styles.menuThumb}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
                <Modal
                  visible={menuOpen}
                  transparent
                  animationType="fade"
                  onRequestClose={() => setMenuOpen(false)}
                >
                  <Pressable
                    style={styles.menuBackdrop}
                    onPress={() => setMenuOpen(false)}
                    accessibilityLabel="إغلاق"
                  >
                    <Image
                      source={{ uri: place.menuUrl }}
                      style={styles.menuFull}
                      resizeMode="contain"
                    />
                  </Pressable>
                </Modal>
              </>
            ) : (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => Linking.openURL(place.menuUrl!)}
                accessibilityRole="link"
                style={styles.menuLink}
              >
                <Ionicons name="open-outline" size={18} color={colors.brand} />
                <Text style={styles.menuLinkText}>افتح المنيو</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        <HoursCard place={place} />

        <View style={styles.card}>
          {address ? (
            <View style={styles.addressRow}>
              <Ionicons name="location-outline" size={18} color={colors.ink2} />
              <Text style={styles.address}>{address}</Text>
            </View>
          ) : null}
          <Text style={styles.updated}>
            آخر تحديث: {relativeUpdateLabel(place.updatedAt)}
          </Text>
        </View>
      </View>
    </ScrollView>
  )
}

function typeChips(place: PublicPlace): string[] {
  if (place.type === PlaceType.PHARMACY) {
    return [
      place.isOpen24Hours && '24 ساعة',
      place.hasDelivery && 'بيوصّل',
      extraField<boolean>(place, 'hasBloodPressure') && 'قياس ضغط',
      extraField<boolean>(place, 'hasBloodSugar') && 'قياس سكر',
    ].filter((c): c is string => !!c)
  }
  if (place.type === PlaceType.RESTAURANT) {
    return [
      extraField<string>(place, 'cuisineType'),
      place.hasDelivery && 'بيوصّل',
    ].filter((c): c is string => !!c)
  }
  return []
}

function dayLabel(rows: PublicPlace['hours'], weekday: number): string {
  const day = rows
    .filter((r) => r.weekday === weekday)
    .sort((a, b) => a.opensMin - b.opensMin)
  if (day.length === 0) return 'إجازة'
  if (day.some((r) => r.opensMin === 0 && r.closesMin === 1440))
    return '24 ساعة'
  return day
    .map((r) => `${timeLabel(r.opensMin)} - ${timeLabel(r.closesMin)}`)
    .join(' ، ')
}

function HoursCard({ place }: { place: PublicPlace }) {
  const styles = useThemedStyles(makeStyles)
  const today = cairoDay(new Date()).weekday
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>المواعيد</Text>
      {place.hours.length === 0 ? (
        <>
          <Text style={styles.muted}>المواعيد غير متاحة</Text>
          {place.openHours ? (
            <Text style={styles.muted}>{place.openHours}</Text>
          ) : null}
        </>
      ) : (
        WEEK.map(({ day, label }) => (
          <View
            key={day}
            style={[styles.hoursRow, day === today && styles.hoursToday]}
          >
            <Text style={[styles.dayName, day === today && styles.todayText]}>
              {label}
            </Text>
            <Text style={[styles.dayHours, day === today && styles.todayText]}>
              {dayLabel(place.hours, day)}
            </Text>
          </View>
        ))
      )}
    </View>
  )
}

function ActionButton({
  icon,
  label,
  primary = false,
  disabled = false,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap
  label: string
  primary?: boolean
  disabled?: boolean
  onPress: () => void
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const fg = disabled ? colors.ink3 : primary ? colors.onBrand : colors.ink
  return (
    <TouchableOpacity
      style={[
        styles.action,
        primary && !disabled ? styles.actionPrimary : styles.actionPlain,
        disabled && styles.actionDisabled,
      ]}
      activeOpacity={0.8}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      <Ionicons name={icon} size={26} color={fg} />
      <Text style={[styles.actionText, { color: fg }]}>{label}</Text>
    </TouchableOpacity>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: { paddingBottom: 48 },
    center: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.md,
      backgroundColor: t.colors.canvas,
    },
    message: { ...typeScale.label, color: t.colors.ink2 },
    retry: {
      paddingHorizontal: space.xl - 2,
      paddingVertical: space.md,
      borderRadius: radius.pill,
      backgroundColor: t.colors.brand,
    },
    retryText: { ...typeScale.label, color: t.colors.onBrand },
    cover: { height: 220, backgroundColor: t.colors.surface2 },
    coverImage: { width: '100%', height: '100%' },
    coverEmpty: { alignItems: 'center', justifyContent: 'center' },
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
    },
    body: { padding: space.lg, gap: space.md + 2 },
    head: { alignItems: 'flex-start', gap: space.xs + 2 },
    name: { ...typeScale.display, color: t.colors.ink },
    sub: {
      ...typeScale.label,
      fontFamily: typeScale.body.fontFamily,
      color: t.colors.ink2,
    },
    actions: { flexDirection: 'row', gap: space.md - 2 },
    action: {
      flex: 1,
      minHeight: 76,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.xs + 2,
      borderRadius: radius.lg,
    },
    actionPrimary: { backgroundColor: t.colors.brand },
    actionPlain: {
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      ...t.elevation.card,
    },
    actionDisabled: { opacity: 0.55, backgroundColor: t.colors.surface2 },
    actionText: { ...typeScale.label },
    card: {
      padding: space.lg,
      gap: space.sm,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      ...t.elevation.card,
    },
    cardTitle: { ...typeScale.headline, color: t.colors.ink },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderRadius: radius.pill,
      backgroundColor: t.colors.brandSoft,
    },
    chipText: {
      ...typeScale.caption,
      fontFamily: typeScale.label.fontFamily,
      color: t.colors.accent,
    },
    bodyText: {
      ...typeScale.label,
      fontFamily: typeScale.body.fontFamily,
      color: t.colors.ink,
    },
    menuThumb: {
      width: '100%',
      height: 200,
      borderRadius: radius.md,
      backgroundColor: t.colors.surface2,
    },
    menuBackdrop: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: DARK.colors.canvas,
    },
    menuFull: { width: '100%', height: '100%' },
    menuLink: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingVertical: space.sm,
    },
    menuLinkText: {
      ...typeScale.label,
      color: t.colors.brand,
    },
    muted: {
      ...typeScale.label,
      fontFamily: typeScale.body.fontFamily,
      color: t.colors.ink2,
    },
    hoursRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingVertical: space.sm,
      paddingHorizontal: space.sm,
      borderRadius: radius.sm,
    },
    hoursToday: { backgroundColor: t.colors.brandSoft },
    dayName: {
      ...typeScale.label,
      fontFamily: typeScale.body.fontFamily,
      color: t.colors.ink2,
    },
    dayHours: { ...typeScale.label, color: t.colors.ink },
    todayText: {
      fontFamily: typeScale.headline.fontFamily,
      color: t.colors.accent,
    },
    addressRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    address: {
      ...typeScale.label,
      fontFamily: typeScale.body.fontFamily,
      color: t.colors.ink,
      flex: 1,
    },
    updated: { ...typeScale.caption, color: t.colors.ink2 },
  })
