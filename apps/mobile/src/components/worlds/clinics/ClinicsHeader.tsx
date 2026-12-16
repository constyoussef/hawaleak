import { useState } from 'react'
import { I18nManager, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { Chip, SegmentedControl, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useArea } from '@/hooks/useArea'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { SPECIALTIES, SPECIALTY_META } from '@/lib/doctors'
import { doctorsCount } from '@/lib/plurals'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import type { Tint } from '../shared/tint'
import { WorldTopBar } from '../shared/WorldTopBar'
import { TodayStrip } from './TodayStrip'

export type ClinicsTab = 'clinics' | 'doctors'

/** Specialties shown before "كل التخصصات". */
const FIRST_SPECIALTIES = 9

/** The hero of the clinics world: headline, the specialty grid, who is seeing patients today, and the tab control. */
export function ClinicsHeader({
  tint,
  tab,
  onTab,
  collecting,
}: {
  tint: Tint
  tab: ClinicsTab
  onTab: (t: ClinicsTab) => void
  collecting: boolean
}) {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const area = useArea()
  const { data } = useDoctors({ pageSize: 1 })
  const doctorTotal = flattenDoctors(data).total
  const [all, setAll] = useState(false)
  const shown = all ? SPECIALTIES : SPECIALTIES.slice(0, FIRST_SPECIALTIES)
  return (
    <View style={styles.header}>
      <WorldTopBar solid />
      <View style={styles.pad}>
        <View accessible accessibilityRole="header" accessibilityLabel="عايز تكشف؟">
          <Text variant="display">عايز تكشف</Text>
          <Text variant="display" style={{ color: tint.fg }}>
            عند مين؟
          </Text>
        </View>
        {area.data ? <Text variant="body" color="ink2">{`في ${area.data.nameAr}`}</Text> : null}
      </View>

      {collecting ? null : (
        <>
          <View style={styles.pad}>
            <Text variant="sectionHeading" accessibilityRole="header" style={styles.sectionTitle}>
              تكشف على إيه؟
            </Text>
            <Lead
              tint={tint}
              label="كل الدكاترة"
              caption={doctorTotal > 0 ? doctorsCount(doctorTotal) : undefined}
              onPress={() => router.push('/doctors/list')}
            />
            <View style={styles.grid}>
              {shown.map((s) => (
                <SpecialtyTile
                  key={s}
                  label={SPECIALTY_META[s].label}
                  icon={SPECIALTY_META[s].icon}
                  tint={tint}
                  onPress={() => router.push(`/doctors/list?specialty=${s}`)}
                />
              ))}
            </View>
            {!all && SPECIALTIES.length > FIRST_SPECIALTIES ? (
              <Chip label="كل التخصصات" icon="chevron-down" onPress={() => setAll(true)} style={styles.more} />
            ) : null}
          </View>

          <TodayStrip tint={tint} />

          <View style={styles.pad}>
            <SegmentedControl
              options={[
                { value: 'clinics', label: 'العيادات' },
                { value: 'doctors', label: 'الدكاترة' },
              ]}
              value={tab}
              onChange={onTab}
            />
          </View>
        </>
      )}
    </View>
  )
}

function Lead({ tint, label, caption, onPress }: { tint: Tint; label: string; caption?: string; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={[label, caption].filter(Boolean).join('، ')}
      onPress={onPress}
      {...handlers}
      style={[styles.lead, { backgroundColor: tint.solid }, animatedStyle]}
    >
      <Ionicons name="people" size={30} color={tint.onSolid} />
      <View style={styles.flex}>
        <Text variant="heading" style={{ color: tint.onSolid }}>
          {label}
        </Text>
        {caption ? (
          <Text variant="caption" style={{ color: tint.onSolid }}>
            {caption}
          </Text>
        ) : null}
      </View>
      <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={22} color={tint.onSolid} />
    </AnimatedPressable>
  )
}

function SpecialtyTile({
  label,
  icon,
  tint,
  onPress,
}: {
  label: string
  icon: keyof typeof Ionicons.glyphMap
  tint: Tint
  onPress: () => void
}) {
  const styles = useThemedStyles(makeStyles)
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      {...handlers}
      style={[styles.tile, { backgroundColor: tint.soft }, animatedStyle]}
    >
      <Ionicons name={icon} size={32} color={tint.fg} />
      <Text variant="label" dense numberOfLines={2} style={styles.tileLabel}>
        {label}
      </Text>
    </AnimatedPressable>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    flex: { flex: 1 },
    pad: { paddingHorizontal: space.lg },
    header: { gap: space.xxl, paddingTop: space.sm, paddingBottom: space.lg },
    sectionTitle: { marginBottom: space.md },
    lead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 76,
      borderRadius: radius.xl,
      paddingHorizontal: space.xl,
      marginBottom: space.md,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
    tile: {
      flexBasis: '30%',
      flexGrow: 1,
      minHeight: 104,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      borderRadius: radius.lg,
      paddingHorizontal: space.xs,
    },
    tileLabel: { textAlign: 'center' },
    more: { alignSelf: 'flex-start', marginTop: space.md },
  })
