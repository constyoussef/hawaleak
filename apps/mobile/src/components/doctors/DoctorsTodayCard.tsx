import { useMemo } from 'react'
import { useRouter } from 'expo-router'
import { ContextCard } from '@/components/places/ContextCard'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { isDoctorsCardHours } from '@/lib/doctors'
import { useDoctorsStrings } from '@/i18n/doctors'

/**
 * Home's daytime contextual card (06:00-18:00 Cairo): doctors seeing
 * patients today, opening that list. Renders nothing at night or when there
 * are none.
 */
export function DoctorsTodayCard() {
  const day = isDoctorsCardHours()
  const router = useRouter()
  const t = useDoctorsStrings()
  const { data } = useDoctors({ today: true, pageSize: 3 }, { enabled: day })
  const total = useMemo(() => flattenDoctors(data).total, [data])

  if (!day || total === 0) return null

  return (
    <ContextCard
      icon="sunny"
      kicker={t.todayKicker}
      title={t.doctorsTodayTitle}
      caption={t.doctorsCount({ total })}
      onPress={() => router.push('/doctors/list?today=1')}
    />
  )
}
