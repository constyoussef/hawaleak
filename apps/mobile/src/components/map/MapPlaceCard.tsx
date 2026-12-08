import { StyleSheet, View } from 'react-native'
import type { PublicPlace } from '@hawaleak/types'
import { Button, IconButton, Surface } from '@/components/ui'
import { PlaceCard } from '@/components/places/PlaceCard'
import { useSavedStore } from '@/store/useSavedStore'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

interface MapPlaceCardProps {
  place: PublicPlace
  onDirections: (place: PublicPlace) => void
  onDetails: (place: PublicPlace) => void
  onToggleSaved: (place: PublicPlace) => void
  onClose: () => void
}

/**
 * The selected pin's card, floating above the tab bar (render inside
 * `<BottomOverlay>`): the same place row as every list, with call and save,
 * then directions and details.
 */
export function MapPlaceCard({
  place,
  onDirections,
  onDetails,
  onToggleSaved,
  onClose,
}: MapPlaceCardProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const isSaved = useSavedStore((s) => !!s.saved[place.id])

  return (
    <Surface
      testID="map-place-card"
      variant="raised"
      radius={radius.lg}
      style={styles.card}
    >
      <PlaceCard
        place={place}
        variant="compact"
        onPress={() => onDetails(place)}
        trailing={
          <IconButton
            icon={isSaved ? 'bookmark' : 'bookmark-outline'}
            color={isSaved ? colors.brand : undefined}
            accessibilityLabel={isSaved ? 'إزالة من المحفوظات' : 'حفظ'}
            onPress={() => onToggleSaved(place)}
          />
        }
      />
      <View style={styles.actions}>
        <Button
          label="الاتجاهات"
          icon="navigate-outline"
          onPress={() => onDirections(place)}
          style={styles.action}
        />
        <Button
          label="التفاصيل"
          variant="secondary"
          onPress={() => onDetails(place)}
          style={styles.action}
        />
        <IconButton
          icon="close"
          accessibilityLabel="إغلاق"
          onPress={onClose}
          size={48}
        />
      </View>
    </Surface>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      marginHorizontal: space.lg,
      marginBottom: space.md,
      overflow: 'hidden',
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingBottom: space.lg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.colors.separator,
      paddingTop: space.md,
    },
    action: { flex: 1 },
  })
