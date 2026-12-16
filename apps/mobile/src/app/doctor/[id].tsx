import { ScrollView, StyleSheet, View } from 'react-native'
import { PlaceType, type DoctorPracticeInfo, type PublicDoctor } from '@hawaleak/types'
import { I18nManager } from 'react-native'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  Arc,
  Button,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  ListSection,
  Numeral,
  SectionHeader,
  Skeleton,
  Surface,
  Text,
} from '@/components/ui'
import { DoctorAvatar } from '@/components/doctors/DoctorAvatar'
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
  todayLine,
} from '@/lib/doctors'
import { cairoDay, displayName, formatDistance } from '@/lib/format'
import { WEEK, dayHoursLabel } from '@/lib/hoursForm'
import { useTint } from '@/components/worlds/shared/tint'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

const CLINIC_COLOR = builtinCategory(PlaceType.CLINIC).colorKey
const backIcon = () => (I18nManager.isRTL ? 'chevron-forward' : 'chevron-back')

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
              icon={backIcon()}
              iconSize={24}
              accessibilityLabel="رجوع"
              onPress={() => router.back()}
            />
          </View>
          {isPending ? (
            <View testID="doctor-skeleton" style={styles.skeleton}>
              <Skeleton width={72} height={72} radius={radius.pill} />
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
  const tint = useTint(CLINIC_COLOR)

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenSafeArea>
        <View style={styles.stateBar}>
          <IconButton
            icon={backIcon()}
            iconSize={24}
            accessibilityLabel="رجوع"
            onPress={() => router.back()}
          />
        </View>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.head, { backgroundColor: tint.soft }]}>
            <View pointerEvents="none" style={styles.arc}>
              <Arc size={150} thickness={5} tint={tint.fg} opacity={0.28} rotate={-30} />
            </View>
            <DoctorAvatar name={name} size={72} />
            <View style={styles.headTexts}>
              <Text variant="largeHeading" accessibilityRole="header">
                {name}
              </Text>
              <Text variant="body" color="ink2">
                {[TITLE_LABEL[doctor.title], meta?.label].filter(Boolean).join(' · ')}
              </Text>
            </View>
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
        onPress={() => phone && callPlace(phone, place.id)}
      />
      <Button
        label="واتساب"
        variant="secondary"
        disabled={!whatsapp}
        style={styles.secondaryAction}
        onPress={() => whatsapp && whatsappPlace(whatsapp, place.id)}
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
  const fee = practice.fee ?? null
  const today = cairoDay(new Date()).weekday
  const address = place.addressAr || place.address || place.district
  const distance =
    practice.distanceKm !== undefined ? formatDistance(practice.distanceKm) : null
  const clinicName = displayName(place)
  const tone = todayLine(practice).tone

  return (
    <View style={styles.section}>
      <SectionHeader title={clinicName} />

      <Surface variant="card" radius={radius.lg} style={styles.practice}>
        <View
          accessible
          style={[styles.hero, tone === 'now' && styles.heroOpen]}
        >
          <TodayLine practice={practice} large />
        </View>
        {fee !== null ? (
          <View
            accessible
            accessibilityLabel={fee === 0 ? 'الكشف مجاني' : `الكشف ${fee}ج`}
            style={styles.feeRow}
          >
            <Text variant="body" color="ink2">
              الكشف
            </Text>
            {fee === 0 ? (
              <Text variant="sectionHeading">مجاني</Text>
            ) : (
              <Numeral size="lg" value={String(fee)} unit="ج" />
            )}
          </View>
        ) : null}
      </Surface>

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
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.lg,
      padding: space.xl,
      borderRadius: radius.xl,
      overflow: 'hidden',
    },
    arc: { position: 'absolute', top: -50, end: -40 },
    headTexts: { flex: 1, gap: space.xs },
    section: { gap: space.md },
    practice: { padding: space.lg, gap: space.md },
    hero: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderRadius: radius.md,
    },
    heroOpen: { backgroundColor: t.colors.openSoft },
    feeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 44,
    },
    today: { backgroundColor: t.colors.surface2 },
    inlineActions: { flexDirection: 'row', gap: space.sm },
    actionBar: {
      paddingTop: space.md,
      paddingHorizontal: space.lg,
      backgroundColor: t.colors.surface,
      borderTopWidth: 1,
      borderTopColor: t.colors.separator,
      ...t.elevation.raised,
      shadowOffset: { width: 0, height: -4 },
    },
    actionRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    primaryAction: { flex: 2, paddingHorizontal: space.md },
    secondaryAction: { flex: 1, paddingHorizontal: space.sm },
  })
