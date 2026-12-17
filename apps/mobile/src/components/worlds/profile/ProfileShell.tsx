import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { useLocale } from '@hawaleak/i18n'
import { IconButton, ListRow, SaveButton, SectionHeader, Text } from '@/components/ui'
import { ClaimThisPlace } from '@/components/owner/ClaimThisPlace'
import { HoursSection } from '@/components/places/HoursSection'
import { PlaceCover } from '@/components/places/PlaceCover'
import { PlaceTopBar } from '@/components/places/PlaceTopBar'
import { useCollapsingHeader } from '@/components/places/useCollapsingHeader'
import { usePlaceView } from '@/components/places/usePlaceView'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { accessRows } from '@/lib/accessInfo'
import { placeCategory } from '@/lib/categories'
import { openDirections } from '@/lib/directions'
import { displayName, relativeUpdateLabel } from '@/lib/format'
import { useSavedStore } from '@/store/useSavedStore'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { radius, space, useThemedStyles, type Theme } from '@/theme'
import { ACTION_BAR_HEIGHT, PlaceActionBar, type PrimaryActionProps } from '../shared/ActionBar'
import type { Tint } from '../shared/tint'
import { TintButton } from './TintButton'

/** Fallback cover height until measured. */
const COVER_FALLBACK = 232

export interface ProfileShellProps {
  place: PublicPlace
  tint: Tint
  /** The world's own opening: what this kind of place is asked about first. Drawn right under the name. */
  opening: ReactNode
  /** A photo cover (or the typographic one). False: no hero, a plain bar on top (pharmacies lead with the answer, not a picture). */
  cover?: boolean
  /** Extra sections under the opening and above hours (menus, doctors, ...). */
  children?: ReactNode
}

/**
 * The one place page every world shares: tracking, the collapsing bar, the
 * sticky action bar (call, WhatsApp, directions behave as everywhere), and the
 * sections every place has (hours, how to get there, address, claim, last
 * update). A world supplies only its opening, so each page feels like its
 * world without a copy of the plumbing.
 */
export function ProfileShell({ place, tint, opening, cover = true, children }: ProfileShellProps) {
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const { locale, isRTL } = useLocale()
  const t = useWorldsSharedStrings()
  usePlaceView(place.id)
  const save = useSavePlace()
  const saved = useSavedStore((s) => !!s.saved[place.id])
  const category = placeCategory(place)
  const categoryLabel = locale === 'en' ? category.nameEn || category.nameAr : category.nameAr
  const access = useMemo(() => accessRows(place), [place])
  const address = place.addressAr || place.address || place.district
  const name = displayName(place)
  const hasPhoto = !!place.coverImage
  const onToggleSave = () => save.mutate({ id: place.id, on: !saved })
  const [coverHeight, setCoverHeight] = useState(COVER_FALLBACK)
  const { onScroll, barOn, barStyle, barTop, enterStyle } = useCollapsingHeader((bar) => (cover ? coverHeight - bar : 0))
  const onCoverLayout = (e: LayoutChangeEvent) => setCoverHeight(e.nativeEvent.layout.height)
  const barBottom = Math.max(insets.bottom + space.sm, space.lg)
  const Primary = useCallback((p: PrimaryActionProps) => <TintButton {...p} tint={tint} />, [tint])
  const saveLabel = saved ? t.removeFromSaved : t.save

  return (
    <View style={styles.screen}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: barBottom + ACTION_BAR_HEIGHT + space.xxl, paddingTop: cover ? 0 : barTop }}
      >
        {cover ? (
          <View onLayout={onCoverLayout}>
            <PlaceCover imageUrl={place.coverImage} colorKey={category.colorKey} icon={category.icon} categoryWord={categoryLabel}>
              <View pointerEvents="box-none" style={[styles.coverButtons, { paddingTop: insets.top + space.sm }]}>
                <IconButton
                  icon={isRTL ? 'chevron-forward' : 'chevron-back'}
                  iconSize={24}
                  variant={hasPhoto ? 'media' : 'default'}
                  accessibilityLabel={t.back}
                  onPress={() => router.back()}
                />
                <SaveButton
                  saved={saved}
                  variant={hasPhoto ? 'media' : 'plain'}
                  accessibilityLabel={saveLabel}
                  onToggle={onToggleSave}
                />
              </View>
            </PlaceCover>
          </View>
        ) : null}

        <Animated.View testID="place-body" style={[styles.body, enterStyle]}>
          <View style={styles.head}>
            <View style={styles.kicker}>
              <View style={[styles.kickerDot, { backgroundColor: tint.fg }]} />
              <Text variant="label" color="ink2">
                {categoryLabel}
              </Text>
            </View>
            <Text variant="largeHeading" accessibilityRole="header">
              {name}
            </Text>
          </View>

          {opening}
          {children}

          <View style={styles.section}>
            <SectionHeader title={t.hoursHeading} />
            <HoursSection place={place} />
          </View>

          {access.length > 0 ? (
            <View style={styles.section} testID="place-access">
              <SectionHeader title={t.howToReachHeading} />
              <View style={styles.bleed}>
                {access.map((r) => (
                  <ListRow key={r.key} icon={r.icon} colorKey={category.colorKey} title={r.text} subtitle={r.label} />
                ))}
              </View>
            </View>
          ) : null}

          {address ? (
            <View style={styles.section}>
              <SectionHeader title={t.addressHeading} />
              <View style={styles.bleed}>
                <ListRow
                  icon="location-outline"
                  colorKey={category.colorKey}
                  title={address}
                  chevron
                  accessibilityLabel={t.directionsTo({ name: address })}
                  onPress={() => openDirections(place)}
                />
              </View>
            </View>
          ) : null}

          <ClaimThisPlace place={place} />

          <Text variant="caption" color="ink2">
            {t.lastUpdated({ label: relativeUpdateLabel(place.updatedAt) })}
          </Text>
        </Animated.View>
      </Animated.ScrollView>

      <PlaceTopBar
        name={name}
        saved={saved}
        onToggleSave={onToggleSave}
        visible={cover ? barOn : true}
        barStyle={cover ? barStyle : undefined}
        top={insets.top}
        height={barTop}
      />

      <PlaceActionBar place={place} primary={Primary} solid bottom={barBottom} />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    coverButtons: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space.lg },
    body: { padding: space.lg, gap: space.xxl },
    head: { alignItems: 'flex-start', gap: space.xs },
    kicker: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    kickerDot: { width: 8, height: 8, borderRadius: radius.pill },
    section: { gap: space.md },
    bleed: { marginHorizontal: -space.lg },
  })
