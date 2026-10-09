import { useMemo, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { Glass, WashBackground } from '@/components/glass'
import { CategoryTiles } from '@/components/places/CategoryTiles'
import { NightPharmacyCard } from '@/components/places/NightPharmacyCard'
import { PlaceCard } from '@/components/places/PlaceCard'
import { EmptyState, ErrorState, LoadingState } from '@/components/states/ListStates'
import { useArea } from '@/hooks/useArea'
import { flattenBrowse, useBrowse } from '@/hooks/useBrowse'
import { visibleCategories } from '@/lib/categories'
import { useTheme, useThemedStyles, type Theme } from '@/theme'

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
    <WashBackground>
      <ScreenSafeArea>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
        >
          {area.data ? (
            <View style={styles.location}>
              <Ionicons name="location" size={18} color={colors.accent} />
              <Text style={styles.locationText}>{area.data.nameAr}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push('/search')}
            accessibilityRole="search"
            accessibilityLabel="ابحث"
          >
            <Glass level="thin" interactive radius={28} style={styles.search}>
              <Ionicons name="search" size={22} color={colors.ink2} />
              <Text style={styles.searchText}>محتاج إيه؟ دوا، أكل…</Text>
            </Glass>
          </TouchableOpacity>

          {area.isPending ? (
            <LoadingState />
          ) : area.isError ? (
            <ErrorState onRetry={area.refetch} />
          ) : types.length === 0 ? (
            <EmptyState message="لسه مفيش أماكن في المنطقة دي." icon="storefront-outline" />
          ) : (
            <>
              <CategoryTiles types={types} onPress={(type) => router.push(`/category/${type}`)} />
              <NightPharmacyCard />
              <Text style={styles.section}>فاتح دلوقتي حواليك</Text>
              {openNow.isPending ? (
                <LoadingState />
              ) : openNow.isError ? (
                <ErrorState onRetry={openNow.refetch} />
              ) : open.length === 0 ? (
                <EmptyState message="مفيش أماكن فاتحة دلوقتي." icon="moon-outline" />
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
    </WashBackground>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 120, gap: 16 },
    location: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    locationText: { color: t.colors.ink, fontSize: 17, fontWeight: '800' },
    search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, minHeight: 56 },
    searchText: { color: t.colors.ink2, fontSize: 16, flex: 1 },
    section: { color: t.colors.ink, fontSize: 18, fontWeight: '800', marginTop: 4 },
    list: { gap: 10 },
  })
