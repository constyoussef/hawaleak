import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Stack, useRouter } from 'expo-router'
import {
  FONT,
  radius,
  space,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { SPECIALTIES, SPECIALTY_META } from '@/lib/doctors'

/** Pick a specialty (or everyone); the list lives at /doctors/list. */
export default function DoctorsHomeScreen() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const accent = colors.category.CLINIC

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Stack.Screen options={{ title: 'دكاترة' }} />
      <TouchableOpacity
        style={styles.all}
        activeOpacity={0.85}
        onPress={() => router.push('/doctors/list')}
        accessibilityRole="button"
      >
        <Ionicons name="people" size={24} color={colors.onBrand} />
        <Text style={styles.allText}>كل الدكاترة</Text>
      </TouchableOpacity>
      <View style={styles.grid}>
        {SPECIALTIES.map((s) => (
          <TouchableOpacity
            key={s}
            style={styles.tile}
            activeOpacity={0.85}
            onPress={() => router.push(`/doctors/list?specialty=${s}`)}
            accessibilityRole="button"
            accessibilityLabel={SPECIALTY_META[s].label}
          >
            <View style={[styles.iconWrap, { backgroundColor: accent.bg }]}>
              <Ionicons
                name={SPECIALTY_META[s].icon}
                size={26}
                color={accent.fg}
              />
            </View>
            <Text style={styles.label} numberOfLines={1}>
              {SPECIALTY_META[s].label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxxl },
    all: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      borderRadius: radius.lg,
      backgroundColor: t.colors.brand,
    },
    allText: {
      color: t.colors.onBrand,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 16,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md - 2 },
    tile: {
      flexBasis: '30%',
      flexGrow: 1,
      minHeight: 96,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      paddingVertical: space.md,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      ...t.elevation.card,
    },
    iconWrap: {
      width: 48,
      height: 48,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 14,
    },
  })
