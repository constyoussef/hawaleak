import { useMemo } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import type { PublicDoctor } from '@hawaleak/types'
import { Skeleton, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { SPECIALTY_META, doctorName, feeLabel, nextSession, sessionRange } from '@/lib/doctors'
import { useWorldsStrings } from '@/i18n/worlds'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import type { Tint } from '../shared/tint'

/** Who is still seeing patients today: a horizontal strip, the time first. A doctor whose sessions are all over is left out; hidden when nobody is (never invented). */
export function TodayStrip({ tint }: { tint: Tint }) {
  const styles = useThemedStyles(makeStyles)
  const t = useWorldsStrings()
  const query = useDoctors({ today: true, pageSize: 8 })
  const doctors = useMemo(() => flattenDoctors(query.data).items, [query.data])
  const entries = useMemo(
    () => doctors.flatMap((d) => {
      const next = nextSession(d)
      return next ? [{ doctor: d, next }] : []
    }),
    [doctors],
  )
  if (query.isPending) {
    return (
      <View testID="today-strip-skeleton" style={styles.strip}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} width={176} height={132} radius={radius.lg} />
        ))}
      </View>
    )
  }
  if (entries.length === 0) return null
  return (
    <View style={styles.block}>
      <Text variant="sectionHeading" accessibilityRole="header" style={styles.pad}>
        {t.clinics.todayHeading}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {entries.map(({ doctor, next }) => (
          <TodayCard key={doctor.id} doctor={doctor} next={next} tint={tint} />
        ))}
      </ScrollView>
    </View>
  )
}

function TodayCard({
  doctor,
  next,
  tint,
}: {
  doctor: PublicDoctor
  next: NonNullable<ReturnType<typeof nextSession>>
  tint: Tint
}) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const router = useRouter()
  const t = useWorldsStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const time = next.now ? t.clinics.nowLabel : next.session ? sessionRange(next.session) : null
  const fee = feeLabel(next.practice.fee)
  const name = doctorName(doctor)
  const specialty = SPECIALTY_META[doctor.specialty]?.label
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={[name, specialty, time ? t.clinics.seeingAtA11y({ time }) : null, fee].filter(Boolean).join(t.common.commaSeparator)}
      onPress={() => router.push(`/doctor/${doctor.id}`)}
      {...handlers}
      style={[styles.card, { borderColor: next.now ? colors.open : colors.separator }, animatedStyle]}
    >
      {time ? (
        <Text variant="heading" style={{ color: next.now ? colors.open : tint.fg }} numberOfLines={1}>
          {time}
        </Text>
      ) : null}
      <Text variant="headline" numberOfLines={2}>
        {name}
      </Text>
      {specialty ? (
        <Text variant="caption" color="ink2" numberOfLines={1}>
          {specialty}
        </Text>
      ) : null}
      {fee ? (
        <Text variant="caption" color="ink2" numberOfLines={1}>
          {fee}
        </Text>
      ) : null}
    </AnimatedPressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    pad: { paddingHorizontal: space.lg },
    block: { gap: space.md },
    strip: { flexDirection: 'row', gap: space.md, paddingHorizontal: space.lg },
    card: {
      width: 176,
      minHeight: 132,
      gap: space.xs,
      padding: space.lg,
      borderRadius: radius.lg,
      borderWidth: 1,
      backgroundColor: t.colors.surface,
    },
  })
