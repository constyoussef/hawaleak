import { useMemo } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import {
  FONT,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { isDoctorsCardHours } from '@/lib/doctors'
import { DoctorCard } from './DoctorCard'

/**
 * Home's daytime contextual card (06:00-18:00 Cairo): up to 3 doctors
 * seeing patients today. Renders nothing at night or when there are none.
 */
export function DoctorsTodayCard() {
  const day = isDoctorsCardHours()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { data } = useDoctors({ today: true, pageSize: 3 }, { enabled: day })
  const doctors = useMemo(() => flattenDoctors(data).items.slice(0, 3), [data])

  if (!day || doctors.length === 0) return null

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.title}>
          <Ionicons name="sunny" size={18} color={colors.accent} />
          <Text style={styles.titleText}>دكاترة بيكشفوا النهارده</Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push('/doctors/list?today=1')}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="link"
        >
          <Text style={styles.link}>عرض الكل</Text>
        </TouchableOpacity>
      </View>
      {doctors.map((d) => (
        <DoctorCard key={d.id} doctor={d} />
      ))}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      padding: space.lg,
      gap: space.md - 2,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      ...t.elevation.card,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    title: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
    titleText: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 15,
    },
    link: {
      color: t.colors.accent,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 13,
    },
  })
