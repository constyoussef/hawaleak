import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicDoctor } from '@hawaleak/types'
import {
  FONT,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { displayName, formatDistance } from '@/lib/format'
import { callPlace } from '@/lib/contact'
import {
  SPECIALTY_META,
  TITLE_LABEL,
  callNumber,
  doctorName,
  feeLabel,
} from '@/lib/doctors'
import { TodayLine } from './TodayLine'

/**
 * Doctor list card, same shape as PlaceCard: name, "specialty · clinic ·
 * distance", the today line, fee, and a call button. Uses the first
 * practice (the API puts the requested clinic first).
 */
export function DoctorCard({ doctor }: { doctor: PublicDoctor }) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const practice = doctor.practices[0]
  const name = doctorName(doctor)
  const meta = [
    SPECIALTY_META[doctor.specialty]?.label,
    practice ? displayName(practice.place) : null,
    practice?.distanceKm !== undefined
      ? formatDistance(practice.distanceKm)
      : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const fee = practice ? feeLabel(practice.fee) : null
  const phone = practice ? callNumber(practice) : null

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => router.push(`/doctor/${doctor.id}`)}
      accessibilityRole="button"
      accessibilityLabel={name}
    >
      <View style={styles.icon}>
        <Ionicons
          name={SPECIALTY_META[doctor.specialty]?.icon ?? 'medkit'}
          size={26}
          color={colors.accent}
        />
      </View>
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
          <Text
            style={styles.title}
          >{`  ${TITLE_LABEL[doctor.title] ?? ''}`}</Text>
        </Text>
        {meta ? (
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
        {practice ? <TodayLine practice={practice} /> : null}
        {fee ? <Text style={styles.meta}>{fee}</Text> : null}
      </View>
      {phone ? (
        <TouchableOpacity
          style={styles.call}
          activeOpacity={0.8}
          onPress={() => callPlace(phone)}
          accessibilityRole="button"
          accessibilityLabel={`اتصال بـ ${name}`}
        >
          <Ionicons name="call" size={22} color={colors.onBrand} />
        </TouchableOpacity>
      ) : null}
    </TouchableOpacity>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md - 2,
      padding: space.md - 2,
      minHeight: 88,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      ...t.elevation.card,
    },
    icon: {
      width: 56,
      height: 56,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brandSoft,
    },
    info: { flex: 1, alignItems: 'flex-start', gap: 3 },
    name: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 16,
    },
    title: {
      color: t.colors.ink2,
      fontFamily: FONT.regular,
      fontSize: 12,
    },
    meta: { color: t.colors.ink2, fontFamily: FONT.regular, fontSize: 12 },
    call: {
      width: 48,
      height: 48,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brand,
    },
  })
