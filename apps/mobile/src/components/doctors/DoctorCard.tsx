import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { PlaceType, type PublicDoctor } from '@hawaleak/types'
import { CategoryIcon, ListRow, Text } from '@/components/ui'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { displayName, formatDistance } from '@/lib/format'
import { callPlace } from '@/lib/contact'
import { builtinCategory } from '@/lib/categories'
import {
  SPECIALTY_META,
  TITLE_LABEL,
  callNumber,
  doctorName,
  feeLabel,
  todayLine,
} from '@/lib/doctors'
import { TodayLine } from './TodayLine'

/**
 * One doctor row, for use inside a `ListSection` (or `GroupedItem`): name,
 * "title · specialty · clinic · distance", the today line, fee and a call
 * button. Uses the first practice (the API puts the requested clinic first).
 * Doctors who are not seeing patients today are dimmed.
 */
export function DoctorCard({
  doctor,
  trailing,
}: {
  doctor: PublicDoctor
  /** Extra trailing control (e.g. the staff edit button), after the call button. */
  trailing?: ReactNode
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const practice = doctor.practices[0]
  const name = doctorName(doctor)
  const meta = [
    TITLE_LABEL[doctor.title],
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
  const unavailable = practice ? todayLine(practice).tone === 'other' : false

  const subtitle = (
    <View style={styles.sub}>
      {meta ? (
        <Text variant="caption" color="ink2" numberOfLines={1}>
          {meta}
        </Text>
      ) : null}
      {practice ? <TodayLine practice={practice} /> : null}
      {fee ? (
        <Text variant="caption" color="ink2">
          {fee}
        </Text>
      ) : null}
    </View>
  )

  const call = phone ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`اتصال بـ ${name}`}
      onPress={() => callPlace(phone)}
      style={styles.call}
    >
      <Ionicons name="call" size={22} color={colors.ink} />
    </Pressable>
  ) : null

  return (
    <ListRow
      title={name}
      subtitle={subtitle}
      leading={
        <CategoryIcon
          icon={SPECIALTY_META[doctor.specialty]?.icon ?? 'medkit'}
          colorKey={builtinCategory(PlaceType.CLINIC).colorKey}
          size={48}
        />
      }
      tall
      dimmed={unavailable}
      accessibilityLabel={name}
      onPress={() => router.push(`/doctor/${doctor.id}`)}
      trailing={
        call || trailing ? (
          <View style={styles.trailing}>
            {call}
            {trailing}
          </View>
        ) : undefined
      }
    />
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    sub: { gap: space.xs, alignItems: 'flex-start' },
    trailing: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    call: {
      width: 48,
      height: 48,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface2,
    },
  })
