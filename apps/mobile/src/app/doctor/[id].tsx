import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import type { DoctorPracticeInfo, PublicDoctor } from '@hawaleak/types'
import {
  radius,
  space,
  typeScale,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { ErrorState, LoadingState } from '@/components/states/ListStates'
import { TodayLine } from '@/components/doctors/TodayLine'
import { useDoctor } from '@/hooks/useDoctors'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import {
  SPECIALTY_META,
  TITLE_LABEL,
  callNumber,
  doctorName,
  feeLabel,
} from '@/lib/doctors'
import { cairoDay, displayName, formatDistance } from '@/lib/format'
import { WEEK, dayHoursLabel } from '@/lib/hoursForm'

/** Doctor mini-profile: who, then one card per clinic with how to reach and when. */
export default function DoctorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data, isPending, isError, refetch } = useDoctor(id)

  if (isPending) return <LoadingState />
  if (isError || !data) return <ErrorState onRetry={refetch} message="تعذر تحميل الدكتور" />
  return <DoctorProfile doctor={data} />
}

function DoctorProfile({ doctor }: { doctor: PublicDoctor }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const name = doctorName(doctor)
  const meta = SPECIALTY_META[doctor.specialty]

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Stack.Screen options={{ title: name }} />
      <View style={styles.head}>
        <View style={styles.avatar}>
          <Ionicons name={meta?.icon ?? 'medkit'} size={36} color={colors.accent} />
        </View>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.sub}>
          {[TITLE_LABEL[doctor.title], meta?.label].filter(Boolean).join(' · ')}
        </Text>
      </View>

      {doctor.practices.length === 0 ? (
        <Text style={styles.muted}>مش متسجل في عيادة دلوقتي</Text>
      ) : (
        doctor.practices.map((p) => <PracticeCard key={p.id} practice={p} />)
      )}
    </ScrollView>
  )
}

function PracticeCard({ practice }: { practice: DoctorPracticeInfo }) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const router = useRouter()
  const { place } = practice
  const phone = callNumber(practice)
  const whatsapp = place.whatsapp || phone
  const fee = feeLabel(practice.fee)
  const today = cairoDay(new Date()).weekday
  const address = place.addressAr || place.address || place.district

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.clinicRow}
        activeOpacity={0.7}
        onPress={() => router.push(`/place/${place.id}`)}
        accessibilityRole="link"
      >
        <Ionicons name="medical" size={18} color={colors.accent} />
        <Text style={styles.clinic} numberOfLines={2}>
          {displayName(place)}
        </Text>
        <Ionicons name="chevron-back" size={18} color={colors.ink3} />
      </TouchableOpacity>
      {address || practice.distanceKm !== undefined ? (
        <Text style={styles.muted}>
          {[address, practice.distanceKm !== undefined ? formatDistance(practice.distanceKm) : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      ) : null}

      <TodayLine practice={practice} large />
      {fee ? <Text style={styles.fee}>{fee}</Text> : null}
      {practice.bookingByPhone ? (
        <View style={styles.bookRow}>
          <Ionicons name="call-outline" size={16} color={colors.ink2} />
          <Text style={styles.muted}>الحجز بالتليفون</Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        <ActionButton
          icon="call"
          label="اتصال"
          primary
          disabled={!phone}
          onPress={() => phone && callPlace(phone)}
        />
        <ActionButton
          icon="logo-whatsapp"
          label="واتساب"
          disabled={!whatsapp}
          onPress={() => whatsapp && whatsappPlace(whatsapp)}
        />
        <ActionButton
          icon="navigate"
          label="الطريق"
          onPress={() => openDirections(place)}
        />
      </View>

      <Text style={styles.subTitle}>المواعيد</Text>
      {practice.hours.length === 0 ? (
        <Text style={styles.muted}>المواعيد مش متسجلة</Text>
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
              {dayHoursLabel(practice.hours, day)}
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
      <Ionicons name={icon} size={24} color={fg} />
      <Text style={[styles.actionText, { color: fg }]}>{label}</Text>
    </TouchableOpacity>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: { padding: space.lg, gap: space.md + 2, paddingBottom: 48 },
    head: { alignItems: 'center', gap: space.xs + 2 },
    avatar: {
      width: 76,
      height: 76,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brandSoft,
    },
    name: { ...typeScale.title, color: t.colors.ink, textAlign: 'center' },
    sub: { ...typeScale.label, color: t.colors.ink2 },
    card: {
      padding: space.lg,
      gap: space.sm,
      alignItems: 'stretch',
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      ...t.elevation.card,
    },
    clinicRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    clinic: { ...typeScale.headline, color: t.colors.ink, flex: 1 },
    muted: { ...typeScale.label, fontFamily: typeScale.body.fontFamily, color: t.colors.ink2 },
    fee: { ...typeScale.label, color: t.colors.ink },
    bookRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
    actions: { flexDirection: 'row', gap: space.md - 2, marginTop: space.xs },
    action: {
      flex: 1,
      minHeight: 68,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.xs,
      borderRadius: radius.lg,
    },
    actionPrimary: { backgroundColor: t.colors.brand },
    actionPlain: {
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    actionDisabled: { opacity: 0.55, backgroundColor: t.colors.surface2 },
    actionText: { ...typeScale.label },
    subTitle: { ...typeScale.headline, color: t.colors.ink, marginTop: space.sm },
    hoursRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingVertical: space.sm,
      paddingHorizontal: space.sm,
      borderRadius: radius.sm,
    },
    hoursToday: { backgroundColor: t.colors.brandSoft },
    dayName: { ...typeScale.label, fontFamily: typeScale.body.fontFamily, color: t.colors.ink2 },
    dayHours: { ...typeScale.label, color: t.colors.ink, flexShrink: 1 },
    todayText: { fontFamily: typeScale.headline.fontFamily, color: t.colors.accent },
  })
