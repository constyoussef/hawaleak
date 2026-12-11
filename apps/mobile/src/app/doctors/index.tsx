import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { PlaceType } from '@hawaleak/types'
import { Stack, useRouter } from 'expo-router'
import { CategoryIcon, ListRow, ListSection, Text } from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { ScreenTitle } from '@/components/navigation/ScreenTitle'
import { builtinCategory } from '@/lib/categories'
import { SPECIALTIES, SPECIALTY_META } from '@/lib/doctors'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

/** Pick a specialty (or everyone); the list lives at /doctors/list. */
export default function DoctorsHomeScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const colorKey = builtinCategory(PlaceType.CLINIC).colorKey

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenSafeArea>
        <ScreenTitle title="دكاترة" onBack={() => router.back()} />
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <ListSection>
            <ListRow
              icon="people"
              colorKey={colorKey}
              title="كل الدكاترة"
              chevron
              onPress={() => router.push('/doctors/list')}
            />
          </ListSection>
          <View style={styles.grid}>
            {SPECIALTIES.map((s) => (
              <Pressable
                key={s}
                style={styles.tile}
                onPress={() => router.push(`/doctors/list?specialty=${s}`)}
                accessibilityRole="button"
                accessibilityLabel={SPECIALTY_META[s].label}
              >
                <CategoryIcon
                  icon={SPECIALTY_META[s].icon}
                  colorKey={colorKey}
                  size={48}
                />
                <Text
                  variant="label"
                  dense
                  numberOfLines={1}
                  style={styles.label}
                >
                  {SPECIALTY_META[s].label}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: {
      paddingHorizontal: space.xl,
      paddingBottom: space.xxxl,
      gap: space.xxl,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    tile: {
      flexBasis: '31%',
      flexGrow: 1,
      minHeight: 96,
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      paddingVertical: space.md,
      paddingHorizontal: space.xs,
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
      ...t.elevation.card,
    },
    label: { textAlign: 'center' },
  })
