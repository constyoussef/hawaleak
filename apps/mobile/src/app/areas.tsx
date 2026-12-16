import { ScrollView, StyleSheet, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import { AreaList } from '@/components/areas/AreaList'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { ScreenTitle } from '@/components/navigation/ScreenTitle'
import { EmptyState, ErrorState, ListSection, SkeletonRow } from '@/components/ui'
import { useAreasStrings } from '@/i18n/areas'
import { useAreas } from '@/hooks/useArea'
import { useUserLocation } from '@/hooks/useUserLocation'
import { useAreaStore } from '@/store/useAreaStore'
import { space, useThemedStyles, type Theme } from '@/theme'

/** Area switcher (M1.3), opened from the area name on home. */
export default function AreasScreen() {
  const styles = useThemedStyles(makeStyles)
  const s = useAreasStrings()
  const router = useRouter()
  const areas = useAreas()
  const { location } = useUserLocation()
  const selected = useAreaStore((s) => s.slug)

  const choose = (slug: string) => {
    useAreaStore.getState().choose(slug)
    router.back()
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenSafeArea>
        <ScreenTitle
          title={s.screenTitle}
          subtitle={s.screenSubtitle}
          onBack={() => router.back()}
        />
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {areas.isPending ? (
            <ListSection>
              <SkeletonRow />
              <SkeletonRow />
            </ListSection>
          ) : areas.isError ? (
            <ErrorState onRetry={areas.refetch} />
          ) : areas.data.length === 0 ? (
            <EmptyState
              icon="map-outline"
              title={s.emptyTitle}
              helper={s.emptyHelper}
            />
          ) : (
            <AreaList
              areas={areas.data}
              selected={selected}
              location={location}
              onSelect={choose}
            />
          )}
        </ScrollView>
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: { paddingHorizontal: space.xl, paddingBottom: space.xxl, gap: space.lg },
  })
