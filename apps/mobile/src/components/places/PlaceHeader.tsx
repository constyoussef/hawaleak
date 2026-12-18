import { useState } from 'react'
import { Image, Share, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { IconButton, SaveButton, Text, isIconName, type TextColor } from '@/components/ui'
import { displayName, formatDistance, statusHeadline } from '@/lib/format'
import { usePlaceStrings } from '@/i18n/place'
import { MEDIA, radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { linear } from '@/theme/gradients'
import type { DetailTint } from './DetailsSection'

/** Height of the photo cover, below the status bar. */
export const COVER_HEIGHT = 210

const STATUS_COLOR: Record<string, TextColor> = { open: 'open', closingSoon: 'closingSoon', closed: 'closed' }

/** What leaves the app when a place is shared: its name and address, nothing invented. */
export function shareText(place: Pick<PublicPlace, 'name' | 'nameAr' | 'addressAr' | 'address'>): string {
  return [displayName(place), place.addressAr || place.address].filter(Boolean).join('\n')
}

export const sharePlace = (place: PublicPlace) => Share.share({ message: shareText(place) }).catch(() => undefined)

/**
 * The top of the place page. With a photo: a short cover with a dark fade
 * toward its bottom and the three round buttons over it. Without: no cover,
 * the same three buttons in a plain row on the page. A photo that fails to
 * load falls back to the plain row (`onPhotoFailed`).
 */
export function PlaceHero({
  place,
  hasPhoto,
  onPhotoFailed,
  insetTop,
  saved,
  onToggleSave,
}: {
  place: PublicPlace
  hasPhoto: boolean
  onPhotoFailed: () => void
  insetTop: number
  saved: boolean
  onToggleSave: () => void
}) {
  const router = useRouter()
  const { colors } = useTheme()
  const { isRTL } = useLocale()
  const t = usePlaceStrings()
  const styles = useThemedStyles(makeStyles)
  const media = hasPhoto
  const disc = media ? undefined : styles.disc
  const buttons = (
    <View pointerEvents="box-none" style={[styles.buttons, { paddingTop: insetTop + space.sm }]}>
      <IconButton
        icon={isRTL ? 'chevron-forward' : 'chevron-back'}
        iconSize={24}
        variant={media ? 'media' : 'default'}
        style={disc}
        accessibilityLabel={t.back}
        onPress={() => router.back()}
      />
      <View style={styles.end}>
        <IconButton
          icon="share-outline"
          variant={media ? 'media' : 'default'}
          style={disc}
          color={media ? undefined : colors.ink}
          accessibilityLabel={t.share}
          onPress={() => sharePlace(place)}
        />
        <View style={disc}>
          <SaveButton
            saved={saved}
            variant={media ? 'media' : 'plain'}
            accessibilityLabel={saved ? t.removeFromSaved : t.save}
            onToggle={onToggleSave}
          />
        </View>
      </View>
    </View>
  )
  if (!media) return <View testID="place-top-row">{buttons}</View>
  return (
    <View testID="place-cover-photo" style={[styles.cover, { height: COVER_HEIGHT + insetTop }]}>
      <Image
        source={{ uri: place.coverImage! }}
        resizeMode="cover"
        onError={onPhotoFailed}
        style={StyleSheet.absoluteFill}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <View
        pointerEvents="none"
        style={styles.fade}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      {buttons}
    </View>
  )
}

/**
 * Name block: the category tile (photo-less pages only), the small
 * "category · sub-type · district" line, the name (2 lines at most) and the
 * one status line.
 */
export function PlaceTitle({
  place,
  tint,
  icon,
  categoryLabel,
  subtype,
  showTile,
}: {
  place: PublicPlace
  tint: DetailTint
  icon?: string | null
  categoryLabel: string
  subtype?: string | null
  showTile: boolean
}) {
  const styles = useThemedStyles(makeStyles)
  const kicker = [categoryLabel, subtype, place.district].filter(Boolean).join(' · ')
  return (
    <View style={styles.title}>
      {showTile ? (
        <View testID="place-category-tile" style={[styles.tile, { backgroundColor: tint.soft }]}>
          <Ionicons name={isIconName(icon) ? icon : 'ellipse-outline'} size={26} color={tint.fg} />
        </View>
      ) : null}
      <Text variant="label" color="ink2" numberOfLines={1}>
        {kicker}
      </Text>
      <Text variant="largeHeading" numberOfLines={2} accessibilityRole="header">
        {displayName(place)}
      </Text>
      <PlaceStatusLine place={place} />
    </View>
  )
}

/** «فاتح · يقفل 1:00 ص · 400 م»: the answer in the status colour, then until when, then the distance (only when it is known). */
export function PlaceStatusLine({ place }: { place: PublicPlace }) {
  const styles = useThemedStyles(makeStyles)
  const t = usePlaceStrings()
  const { headline, caption, tone } = statusHeadline(place.openStatus)
  const distance = place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const color = STATUS_COLOR[tone] ?? 'ink2'
  const parts = [caption, distance].filter((x): x is string => !!x)
  return (
    <View
      testID="place-status-line"
      accessible
      accessibilityLabel={[headline, caption, distance ? t.approxDistance({ distance }) : null]
        .filter(Boolean)
        .join(t.commaSeparator)}
      style={styles.status}
    >
      <Text variant="headline" color={color}>
        {headline}
      </Text>
      {parts.map((part) => (
        <View key={part} style={styles.part}>
          <Text variant="body" color="ink2">
            {' · '}
          </Text>
          <Text variant="body" color="ink2">
            {part}
          </Text>
        </View>
      ))}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    cover: { width: '100%', overflow: 'hidden', backgroundColor: t.colors.surface3 },
    fade: {
      position: 'absolute',
      start: 0,
      end: 0,
      bottom: 0,
      height: 110,
      experimental_backgroundImage: linear('to bottom', [
        ['transparent', '0%'],
        [MEDIA.panel, '100%'],
      ]),
    },
    buttons: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      paddingHorizontal: space.lg,
    },
    end: { flexDirection: 'row', gap: space.sm },
    disc: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
    status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
    part: { flexDirection: 'row', alignItems: 'center' },
    title: { alignItems: 'flex-start', gap: space.xs },
    tile: {
      width: 52,
      height: 52,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: space.xs,
    },
  })
