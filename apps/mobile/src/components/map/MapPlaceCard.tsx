import { I18nManager, StyleSheet, View } from 'react-native'
import type { PublicPlace } from '@hawaleak/types'
import {
  AppText,
  Button,
  CategoryIcon,
  IconButton,
  Numeral,
  SaveButton,
  StatusPill,
  Surface,
} from '@/components/ui'
import { callPlace } from '@/lib/contact'
import { placeCategory } from '@/lib/categories'
import { displayName, distanceParts, formatDistance } from '@/lib/format'
import { useSavedStore } from '@/store/useSavedStore'
import { radius, space, useThemedStyles, type Theme } from '@/theme'

interface MapPlaceCardProps {
  place: PublicPlace
  onDirections: (place: PublicPlace) => void
  onDetails: (place: PublicPlace) => void
  onToggleSaved: (place: PublicPlace) => void
  onClose: () => void
}

/**
 * The selected pin's card, floating above the tab bar: category disc, name,
 * status line, the distance as a numeral and a close button; then call
 * (primary), directions, save and details.
 */
export function MapPlaceCard({
  place,
  onDirections,
  onDetails,
  onToggleSaved,
  onClose,
}: MapPlaceCardProps) {
  const styles = useThemedStyles(makeStyles)
  const isSaved = useSavedStore((s) => !!s.saved[place.id])
  const category = placeCategory(place)
  const name = displayName(place)
  const distance =
    place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const parts = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null

  return (
    <Surface
      testID="map-place-card"
      variant="raised"
      radius={radius.xl}
      style={styles.card}
    >
      <View style={styles.top}>
        <CategoryIcon
          icon={category.icon}
          colorKey={category.colorKey}
          size={44}
        />
        <View style={styles.texts}>
          <AppText variant="sectionHeading" accessibilityRole="header" numberOfLines={1}>
            {name}
          </AppText>
          <StatusPill status={place.openStatus} />
        </View>
        {parts ? <Numeral size="lg" value={parts.value} unit={parts.unit} /> : null}
        <IconButton
          icon="close"
          accessibilityLabel="إغلاق"
          onPress={onClose}
          style={styles.close}
        />
      </View>
      <View style={styles.actions}>
        {place.phone ? (
          <Button
            label="اتصل"
            icon="call"
            accessibilityLabel={`اتصال بـ ${name}`}
            onPress={() => callPlace(place.phone!, place.id)}
            style={styles.action}
          />
        ) : null}
        <Button
          label="الاتجاهات"
          variant="secondary"
          onPress={() => onDirections(place)}
          style={styles.action}
        />
        <View style={styles.disc}>
          <SaveButton
            saved={isSaved}
            size={48}
            accessibilityLabel={isSaved ? 'إزالة من المحفوظات' : 'حفظ'}
            onToggle={() => onToggleSaved(place)}
          />
        </View>
        <IconButton
          icon={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'}
          accessibilityLabel="التفاصيل"
          size={48}
          onPress={() => onDetails(place)}
          style={styles.disc}
        />
      </View>
    </Surface>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      marginHorizontal: space.md,
      padding: space.lg,
      gap: space.md,
    },
    top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
    texts: { flex: 1, gap: space.hair, alignItems: 'flex-start' },
    close: { marginTop: -space.sm, marginEnd: -space.sm },
    actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    action: { flex: 1 },
    disc: { borderRadius: radius.pill, backgroundColor: t.colors.surface2 },
  })
