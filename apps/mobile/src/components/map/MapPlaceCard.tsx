import { StyleSheet, View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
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
import { CallButton } from '@/components/worlds/shared/CallButton'
import { useWorldTint } from '@/components/worlds/useWorldTint'
import { useMapStrings } from '@/i18n/map'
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
  const { isRTL } = useLocale()
  const s = useMapStrings()
  const isSaved = useSavedStore((st) => !!st.saved[place.id])
  const category = placeCategory(place)
  const tint = useWorldTint(category)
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
      <View style={[styles.rule, { backgroundColor: tint.fg }]} />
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
          accessibilityLabel={s.card.close}
          onPress={onClose}
          style={styles.close}
        />
      </View>
      <View style={styles.actions}>
        {place.phone ? (
          <CallButton
            phone={place.phone}
            placeId={place.id}
            name={name}
            tint={tint}
            variant="wide"
            style={styles.action}
          />
        ) : null}
        <Button
          label={s.card.directions}
          variant="secondary"
          onPress={() => onDirections(place)}
          style={styles.action}
        />
        <View style={styles.disc}>
          <SaveButton
            saved={isSaved}
            size={48}
            accessibilityLabel={isSaved ? s.card.removeSaved : s.card.save}
            onToggle={() => onToggleSaved(place)}
          />
        </View>
        <IconButton
          icon={isRTL ? 'arrow-back' : 'arrow-forward'}
          accessibilityLabel={s.card.details}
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
    // A short bar in the category's colour: you know which world the pin is from.
    rule: { alignSelf: 'center', width: 36, height: 4, borderRadius: radius.pill, marginTop: -space.xs },
    top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
    texts: { flex: 1, gap: space.hair, alignItems: 'flex-start' },
    close: { marginTop: -space.sm, marginEnd: -space.sm },
    actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    action: { flex: 1 },
    disc: { borderRadius: radius.pill, backgroundColor: t.colors.surface2 },
  })
