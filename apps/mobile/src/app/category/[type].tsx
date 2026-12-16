import { useLocalSearchParams, useRouter } from 'expo-router'
import { Stack } from 'expo-router'
import { View } from 'react-native'
import { EmptyState } from '@/components/ui'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { worldFor } from '@/components/worlds/registry'
import { findCategory } from '@/lib/categories'
import { useCategories } from '@/hooks/useCategories'
import { usePlaceStrings } from '@/i18n/place'
import { space, useTheme } from '@/theme'

/**
 * The route param is a category slug, or an old `PHARMACY`-style type from
 * links made before M1.2. Each category opens its own world (see
 * `components/worlds/registry.ts`); a category with no world of its own gets
 * the generic one.
 */
export default function CategoryScreen() {
  const params = useLocalSearchParams<{ type: string; openNow?: string }>()
  const router = useRouter()
  const { colors } = useTheme()
  const t = usePlaceStrings()
  const category = findCategory(useCategories(), params.type)
  if (!category) {
    return (
      <ScreenSafeArea style={{ backgroundColor: colors.canvas }}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={{ padding: space.lg }}>
          <EmptyState
            title={t.categoryNotFound}
            icon="help-circle-outline"
            action={{ label: t.back, onPress: () => router.back() }}
          />
        </View>
      </ScreenSafeArea>
    )
  }
  const { List } = worldFor(category)
  return <List category={category} openNowParam={params.openNow} />
}
