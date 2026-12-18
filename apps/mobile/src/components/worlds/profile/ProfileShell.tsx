import { useState, type ReactNode } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useLocale } from '@hawaleak/i18n'
import type { PublicPlace } from '@hawaleak/types'
import { SectionHeader, Text } from '@/components/ui'
import { ClaimThisPlace } from '@/components/owner/ClaimThisPlace'
import { DetailsSection, type DetailGroup } from '@/components/places/DetailsSection'
import { HoursSection } from '@/components/places/HoursSection'
import { PlaceActionRow } from '@/components/places/PlaceActionRow'
import { PlaceHero, PlaceTitle, sharePlace } from '@/components/places/PlaceHeader'
import { commonFactItems } from '@/components/places/placeFacts'
import { PlaceInfoSection } from '@/components/places/PlaceInfoSection'
import { PlaceTopBar } from '@/components/places/PlaceTopBar'
import { useCollapsingHeader } from '@/components/places/useCollapsingHeader'
import { usePlaceView } from '@/components/places/usePlaceView'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { placeCategory } from '@/lib/categories'
import { displayName, relativeUpdateLabel } from '@/lib/format'
import { useSavedStore } from '@/store/useSavedStore'
import { usePlaceStrings } from '@/i18n/place'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { space, useThemedStyles, type Theme } from '@/theme'
import type { Tint } from '../shared/tint'

export interface ProfileShellProps {
  place: PublicPlace
  tint: Tint
  /** What this kind of place leads with, drawn right under the actions (a clinic's doctors). Optional. */
  opening?: ReactNode
  /** The category's true facts, as grouped icon rows under «التفاصيل». Empty groups are dropped. */
  details?: DetailGroup[]
  /** The place's sub-type for the small line over the name ("family cafe", "gym"). */
  subtype?: string | null
  /** Add «بيوصّل» and «بيقبل كارت» to the details when the place has them (default). A page that lists them itself in its own order turns this off. */
  commonFacts?: boolean
  /** Extra sections under the details and above hours (menu, offers, ...). */
  children?: ReactNode
}

/**
 * The one place page every world shares, top to bottom: the header (a short
 * photo cover, or a plain row of round buttons with a category tile), the
 * name block with the one status line, the action row (call, WhatsApp,
 * directions), the details, hours, the place (how to reach, address, phone)
 * and the footer (claim, last update). A world supplies only its opening and
 * facts, so every page feels like its world without a copy of the plumbing.
 */
export function ProfileShell({ place, tint, opening, details = [], subtype, commonFacts = true, children }: ProfileShellProps) {
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const { locale } = useLocale()
  const t = useWorldsSharedStrings()
  const placeT = usePlaceStrings()
  usePlaceView(place.id)
  const save = useSavePlace()
  const saved = useSavedStore((s) => !!s.saved[place.id])
  const category = placeCategory(place)
  const categoryLabel = locale === 'en' ? category.nameEn || category.nameAr : category.nameAr
  const name = displayName(place)
  const [photoFailed, setPhotoFailed] = useState(false)
  const hasPhoto = !!place.coverImage && !photoFailed
  const onToggleSave = () => save.mutate({ id: place.id, on: !saved })
  const [heroHeight, setHeroHeight] = useState(0)
  // With a photo the bar fades in once the cover has gone; without, once the plain button row has.
  const { onScroll, barOn, barStyle, barTop, enterStyle } = useCollapsingHeader((bar) =>
    hasPhoto && heroHeight > 0 ? heroHeight - bar : bar,
  )
  const onHeroLayout = (e: LayoutChangeEvent) => setHeroHeight(e.nativeEvent.layout.height)

  return (
    <View style={styles.screen}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, space.lg) + space.xxl }}
      >
        <View onLayout={onHeroLayout}>
          <PlaceHero
            place={place}
            hasPhoto={hasPhoto}
            onPhotoFailed={() => setPhotoFailed(true)}
            insetTop={insets.top}
            saved={saved}
            onToggleSave={onToggleSave}
          />
        </View>

        <Animated.View testID="place-body" style={[styles.body, enterStyle]}>
          <PlaceTitle
            place={place}
            tint={tint}
            icon={category.icon}
            categoryLabel={categoryLabel}
            subtype={subtype}
            showTile={!hasPhoto}
          />

          <PlaceActionRow place={place} />

          {opening}
          <DetailsSection groups={commonFacts ? [...details, { key: 'common', items: commonFactItems(place, placeT) }] : details} tint={tint} />
          {children}

          <View style={styles.section}>
            <SectionHeader title={t.hoursHeading} />
            <HoursSection place={place} />
          </View>

          <PlaceInfoSection place={place} colorKey={category.colorKey} />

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
        onShare={() => sharePlace(place)}
        visible={barOn}
        barStyle={barStyle}
        top={insets.top}
        height={barTop}
      />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    body: { padding: space.lg, gap: space.xl },
    section: { gap: space.md },
  })
