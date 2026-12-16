import { FlatList, Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import {
  Button,
  CategoryIcon,
  EmptyState,
  ErrorState,
  Numeral,
  Text,
  isIconName,
} from '@/components/ui'
import { GroupedItem } from '@/components/places/GroupedItem'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useMyPlaces } from '@/hooks/useStaffPlaces'
import { placeCategory } from '@/lib/categories'
import { displayName, relativeUpdateLabel } from '@/lib/format'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStaffStrings } from '@/i18n/staff'

/** إضافاتي: what I added this week; tap a row to fix a mistake. */
export default function RecentEntriesScreen() {
  const router = useRouter()
  const t = useStaffStrings().recent
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const { data = [], isLoading, isError, refetch, isRefetching } = useMyPlaces()

  if (isLoading) return <ScreenSkeleton />
  if (isError)
    return (
      <View style={styles.pad}>
        <ErrorState onRetry={refetch} />
      </View>
    )

  return (
    <View style={styles.screen}>
      <FlatList
        data={data}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        onRefresh={refetch}
        refreshing={isRefetching}
        ListHeaderComponent={
          <View style={styles.head}>
            <Text variant="largeHeading" accessibilityRole="header" style={styles.title}>
              {t.title}
            </Text>
            {data.length > 0 ? (
              <Numeral
                value={String(data.length)}
                unit={t.unit}
                accessibilityLabel={t.countA11y({ count: data.length })}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            title={t.empty}
            icon="add-circle-outline"
            action={{ label: t.add, onPress: () => router.push('/staff/add') }}
          />
        }
        renderItem={({ item, index }) => (
          <GroupedItem index={index} count={data.length}>
            <EntryRow place={item} onPress={() => router.push(`/staff/edit/${item.id}`)} />
          </GroupedItem>
        )}
      />
      {data.length > 0 ? (
        <View style={[styles.bar, { paddingBottom: space.lg + Math.min(insets.bottom, space.xl) }]}>
          <Button
            label={t.add}
            icon="add"
            size="lg"
            fullWidth
            onPress={() => router.push('/staff/add')}
          />
        </View>
      ) : null}
    </View>
  )
}

function EntryRow({ place, onPress }: { place: PublicPlace; onPress: () => void }) {
  const { colors } = useTheme()
  const t = useStaffStrings().recent
  const styles = useThemedStyles(makeStyles)
  const category = placeCategory(place)
  const name = displayName(place)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.editA11y({ name })}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <CategoryIcon
        icon={isIconName(category.icon) ? category.icon : 'ellipse-outline'}
        colorKey={category.colorKey}
        size={40}
      />
      <View style={styles.texts}>
        <Text variant="bodyLarge" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="bodySmall" color="ink2" numberOfLines={1}>
          {relativeUpdateLabel(place.updatedAt)}
        </Text>
      </View>
      <Ionicons name="create-outline" size={20} color={colors.ink2} />
    </Pressable>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    pad: { padding: space.xl },
    list: { padding: space.xl, paddingBottom: space.xxxl, flexGrow: 1 },
    head: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: space.md,
      paddingBottom: space.lg,
    },
    title: { flexShrink: 1 },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 68, paddingVertical: space.sm },
    pressed: { backgroundColor: t.colors.surface2 },
    texts: { flex: 1 },
    bar: {
      paddingHorizontal: space.xl,
      paddingTop: space.lg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.colors.separator,
      backgroundColor: t.colors.surface,
      ...t.elevation.raised,
    },
  })
