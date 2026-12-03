import { useMemo, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { PlaceType } from '@hawaleak/types'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { AppText, SearchField } from '@/components/ui'
import { CategoryTiles } from '@/components/places/CategoryTiles'
import { NightPharmacyCard } from '@/components/places/NightPharmacyCard'
import { DoctorsTodayCard } from '@/components/doctors/DoctorsTodayCard'
import { PlaceCard } from '@/components/places/PlaceCard'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/states/ListStates'
import { useArea } from '@/hooks/useArea'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { visibleCategories } from '@/lib/categories'
import { isDoctorsCardHours } from '@/lib/doctors'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Home: where am I, what do I need, what is open now. */
export default function HomeScreen() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const area = useArea()
  const openNow = useBrowse({ openNow: true })
  const [refreshing, setRefreshing] = useState(false)

  const types = useMemo(() => visibleCategories(area.data?.types), [area.data])
  const open = useMemo(() => flattenBrowse(openNow.data).items, [openNow.data])

  const refresh = async () => {
    setRefreshing(true)
    await Promise.all([area.refetch(), openNow.refetch()])
    setRefreshing(false)
  }

  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.accent}
            />
          }
        >
          {area.data ? (
            <View style={styles.location}>
              <Ionicons name="location" size={18} color={colors.accent} />
              <AppText variant="headline">{area.data.nameAr}</AppText>
            </View>
          ) : null}

          <SearchField
            placeholder="محتاج إيه؟ دوا، أكل…"
            accessibilityLabel="ابحث"
            onPress={() => router.push('/search')}
          />

          {area.isPending ? (
            <LoadingState />
          ) : area.isError ? (
            <ErrorState onRetry={area.refetch} />
          ) : types.length === 0 ? (
            <EmptyState
              message="لسه مفيش أماكن في المنطقة دي."
              icon="storefront-outline"
            />
          ) : (
            <>
              <CategoryTiles
                types={types}
                onPress={(type) => router.push(`/category/${type}`)}
                onDoctorsPress={
                  types.includes(PlaceType.CLINIC)
                    ? () => router.push('/doctors')
                    : undefined
                }
              />
              {/* One contextual card at a time: doctors by day, pharmacies at night. */}
              {isDoctorsCardHours() ? (
                <DoctorsTodayCard />
              ) : (
                <NightPharmacyCard />
              )}
              <AppText variant="headline" style={styles.section}>
                فاتح دلوقتي حواليك
              </AppText>
              {openNow.isPending ? (
                <LoadingState />
              ) : openNow.isError ? (
                <ErrorState onRetry={openNow.refetch} />
              ) : open.length === 0 ? (
                <EmptyState
                  message="مفيش أماكن فاتحة دلوقتي."
                  icon="moon-outline"
                />
              ) : (
                <View style={styles.list}>
                  {open.map((p) => (
                    <PlaceCard key={p.id} place={p} />
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: {
      paddingHorizontal: space.lg,
      paddingTop: space.md,
      paddingBottom: space.xxl,
      gap: space.lg,
    },
    location: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
    section: { marginTop: space.xs },
    list: { gap: space.md },
  })
