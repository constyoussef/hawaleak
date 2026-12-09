import { ScrollView, StyleSheet, View } from 'react-native'
import { PlaceType, type DoctorPracticeInfo, type PublicDoctor } from '@hawaleak/types'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  Button,
  CategoryIcon,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  ListSection,
  SectionHeader,
  Skeleton,
  Text,
} from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { TodayLine } from '@/components/doctors/TodayLine'
import { useDoctor } from '@/hooks/useDoctors'
import { builtinCategory } from '@/lib/categories'
import { callPlace, whatsappPlace } from '@/lib/contact'
import { openDirections } from '@/lib/directions'
import {
  SPECIALTY_META,
  TITLE_LABEL,
  callNumber,
  doctorName,
  feeLabel,
  todayLine,
} from '@/lib/doctors'
import { cairoDay, displayName, formatDistance } from '@/lib/format'
import { WEEK, dayHoursLabel } from '@/lib/hoursForm'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

const CLINIC_COLOR = builtinCategory(PlaceType.CLINIC).colorKey

/** Doctor profile: who, then per clinic when and where, and a sticky call / WhatsApp / directions bar. */
export default function DoctorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const { data, isPending, isError, refetch } = useDoctor(id)

  if (isPending || isError || !data) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ headerShown: false }} />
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
          {isPending ? (
            <View testID="doctor-skeleton" style={styles.skeleton}>
              <Skeleton width={72} height={72} radius={radius.md} />
              <Skeleton width="60%" height={26} />
              <Skeleton height={64} radius={radius.md} />
              <Skeleton height={160} radius={radius.md} />
            </View>
          ) : (
            <View style={styles.statePad}>
              {isError ? (
                <ErrorState onRetry={refetch} title="تعذر تحميل الدكتور" />
              ) : (
                <EmptyState
                  title="الدكتور غير موجود"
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
  return <DoctorProfile doctor={data} />
}

function DoctorProfile({ doctor }: { doctor: PublicDoctor }) {
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const name = doctorName(doctor)
  const meta = SPECIALTY_META[doctor.specialty]
  const single = doctor.practices.length === 1 ? doctor.practices[0] : null

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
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
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.head}>
            <CategoryIcon
              icon={meta?.icon ?? 'medkit'}
              colorKey={CLINIC_COLOR}
              size={72}
            />
            <Text variant="title1" accessibilityRole="header">
              {name}
            </Text>
            <Text variant="callout" color="ink2">
              {[TITLE_LABEL[doctor.title], meta?.label]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>

          {doctor.practices.length === 0 ? (
            <EmptyState
              title="مش متسجل في عيادة دلوقتي"
              icon="medkit-outline"
            />
          ) : (
            doctor.practices.map((p) => (
              <PracticeSection
                key={p.id}
                practice={p}
                showActions={!single}
              />
            ))
          )}
        </ScrollView>
      </ScreenSafeArea>

      {single ? (
        <View
          style={[
            styles.actionBar,
            { paddingBottom: Math.max(insets.bottom, space.md) },
          ]}
        >
          <PracticeActions practice={single} name={name} sticky />
        </View>
      ) : null}
    </View>
  )
}

/** Call / WhatsApp / directions for one clinic; each only when there is a number or a place. */
function PracticeActions({
  practice,
  name,
  sticky = false,
}: {
  practice: DoctorPracticeInfo
  name: string
  sticky?: boolean
}) {
  const styles = useThemedStyles(makeStyles)
  const { place } = practice
  const phone = callNumber(practice)
  const whatsapp = place.whatsapp || phone
  return (
    <View style={sticky ? styles.actionRow : styles.inlineActions}>
      <Button
        label="اتصل"
        icon="call"
        disabled={!phone}
        style={styles.primaryAction}
        accessibilityLabel={`اتصال بـ ${name}`}
        onPress={() => phone && callPlace(phone)}
      />
      <Button
        label="واتساب"
        variant="secondary"
        disabled={!whatsapp}
        style={styles.secondaryAction}
        onPress={() => whatsapp && whatsappPlace(whatsapp)}
      />
      <Button
        label="الطريق"
        variant="secondary"
        style={styles.secondaryAction}
        onPress={() => openDirections(place)}
      />
    </View>
  )
}

function PracticeSection({
  practice,
  showActions,
}: {
  practice: DoctorPracticeInfo
  /** Per-clinic actions, when the sticky bar can't stand for one clinic. */
  showActions: boolean
}) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { place } = practice
  const fee = feeLabel(practice.fee)
  const today = cairoDay(new Date()).weekday
  const address = place.addressAr || place.address || place.district
  const distance =
    practice.distanceKm !== undefined ? formatDistance(practice.distanceKm) : null
  const clinicName = displayName(place)
  const tone = todayLine(practice).tone

  return (
    <View style={styles.section}>
      <SectionHeader title={clinicName} />

      <View
        accessible
        style={[
          styles.hero,
          tone === 'now' ? styles.heroOpen : styles.heroNeutral,
        ]}
      >
        <TodayLine practice={practice} large />
      </View>

      {showActions ? (
        <PracticeActions practice={practice} name={clinicName} />
      ) : null}

      <ListSection>
        <ListRow
          icon="medical-outline"
          colorKey={CLINIC_COLOR}
          title={clinicName}
          subtitle={[address, distance].filter(Boolean).join(' · ') || undefined}
          chevron
          accessibilityLabel={`فتح ${clinicName}`}
          onPress={() => router.push(`/place/${place.id}`)}
        />
        {fee ? (
          <ListRow icon="cash-outline" colorKey={CLINIC_COLOR} title={fee} />
        ) : null}
        {practice.bookingByPhone ? (
          <ListRow
            icon="call-outline"
            colorKey={CLINIC_COLOR}
            title="الحجز بالتليفون"
          />
        ) : null}
      </ListSection>

      <SectionHeader title="المواعيد" />
      {practice.hours.length === 0 ? (
        <ListSection>
          <ListRow icon="time-outline" title="المواعيد مش متسجلة" />
        </ListSection>
      ) : (
        <ListSection>
          {WEEK.map(({ day, label }) => (
            <View key={day} style={day === today ? styles.today : undefined}>
              <ListRow
                title={day === today ? `النهارده (${label})` : label}
                value={dayHoursLabel(practice.hours, day)}
              />
            </View>
          ))}
        </ListSection>
      )}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    stateBar: { paddingHorizontal: space.lg, paddingVertical: space.sm },
    statePad: { paddingHorizontal: space.lg },
    skeleton: { padding: space.lg, gap: space.lg },
    content: {
      padding: space.lg,
      gap: space.xxxl,
      paddingBottom: space.huge,
    },
    head: { alignItems: 'center', gap: space.sm },
    section: { gap: space.md },
    hero: {
      minHeight: 64,
      justifyContent: 'center',
      padding: space.md,
      borderRadius: radius.md,
    },
    heroOpen: { backgroundColor: t.colors.openSoft },
    heroNeutral: { backgroundColor: t.colors.surface2 },
    today: { backgroundColor: t.colors.surface2 },
    inlineActions: { flexDirection: 'row', gap: space.sm },
    actionBar: {
      paddingTop: space.md,
      paddingHorizontal: space.lg,
      backgroundColor: t.colors.surface,
      borderTopWidth: 1,
      borderTopColor: t.colors.separator,
    },
    actionRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    primaryAction: { flex: 2, paddingHorizontal: space.md },
    secondaryAction: { flex: 1, paddingHorizontal: space.sm },
  })
