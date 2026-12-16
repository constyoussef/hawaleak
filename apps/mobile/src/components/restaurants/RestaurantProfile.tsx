import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Image,
  Linking,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import {
  CategoryIcon,
  IconButton,
  Numeral,
  SaveButton,
  SectionHeader,
  Text,
  type IconName,
} from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { HoursSection } from '@/components/places/HoursSection'
import { ClaimThisPlace } from '@/components/owner/ClaimThisPlace'
import { useCategories } from '@/hooks/useCategories'
import { useSavePlace } from '@/hooks/usePlaceActions'
import { accessRows } from '@/lib/accessInfo'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { openDirections } from '@/lib/directions'
import { displayName, distanceParts, formatDistance, relativeUpdateLabel, statusHeadline } from '@/lib/format'
import { isImageUrl } from '@/lib/media'
import { trackEvent } from '@/lib/usage'
import { useSavedStore } from '@/store/useSavedStore'
import {
  GLASS,
  radius,
  space,
  useMotion,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { BrandButton } from '@/components/worlds/shared/BrandButton'
import {
  cuisineGlyph,
  cuisineValue,
  mealPriceLabel,
  placeCuisine,
  restaurantFeatures,
} from './cuisines'
import { EmberScreen } from './EmberScreen'
import { Glass } from '@/components/worlds/shared/Glass'
import { glow, linear } from '@/theme/gradients'
import { Hero } from './Hero'
import { InfoRow } from './InfoRow'
import { MenuCard } from './MenuCard'
import { MenuViewer } from './MenuViewer'
import { StatusText } from '@/components/worlds/shared/StatusText'
import { PlaceTopBar } from '@/components/places/PlaceTopBar'
import { useCollapsingHeader } from '@/components/places/useCollapsingHeader'
import { usePlaceView } from '@/components/places/usePlaceView'
import { ACTION_BAR_HEIGHT, PlaceActionBar } from '@/components/worlds/shared/ActionBar'

/** How far the glass panel rides up over the hero. */
export const OVERLAP = 72
/** Hero height with no photo. */
const HERO_PLAIN = 260
/** The hero photo: this share of the window height, at most MAX. */
const HERO_SHARE = 0.52
const HERO_MAX = 460
/** Height of the collapsed top bar below the status bar. */
const BAR_HEIGHT = 56
/** Scroll distance over which the top bar fades in. */
const FADE_DISTANCE = 48
/** From the top of the glass panel to the bottom of the name (badge + name), for when the bar takes over. */
const NAME_BOTTOM = 130
/** Resting offset of the content before it eases in. */
const ENTER_OFFSET = 12
/** The floating action bar: 56 buttons and 8 padding. */
const MARGIN = space.lg

const HIDDEN = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const

/**
 * The restaurant page (Ember): a full-bleed hero, a glass panel riding over it
 * with the cuisine, name, status and price band, the menu as the star of the
 * page, the usual sections as glass panels, and a floating glass action bar.
 * Every fact is from `PublicPlace`; no rating, no invented data.
 */
export function RestaurantProfile({ place }: { place: PublicPlace }) {
  return (
    <EmberScreen>
      <Profile place={place} />
    </EmberScreen>
  )
}

function Profile({ place }: { place: PublicPlace }) {
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const { reduced, timing } = useMotion()
  const { height: windowHeight } = useWindowDimensions()
  const { locale, isRTL } = useLocale()
  const t = useRestaurantsStrings()
  const save = useSavePlace()
  const saved = useSavedStore((s) => !!s.saved[place.id])
  const category = placeCategory(place)
  const categories = useCategories()
  const defs = useMemo(() => definitionsFor(categories, category.id), [categories, category.id])
  const cuisine = placeCuisine(place, defs, locale)
  const price = mealPriceLabel(place, defs, locale)
  const features = useMemo(() => restaurantFeatures(place, defs, locale), [place, defs, locale])
  const access = useMemo(() => accessRows(place), [place])
  const address = place.addressAr || place.address || place.district
  const offerings = place.offerings?.trim()
  const name = displayName(place)
  const distance = place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const dist = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const { headline, caption } = statusHeadline(place.openStatus)
  const menuUrl = place.menuUrl
  const menuIsImage = isImageUrl(menuUrl)
  const [menuOpen, setMenuOpen] = useState(false)
  const [heroFailed, setHeroFailed] = useState(false)
  const photo = !!place.coverImage && !heroFailed
  const heroHeight = photo ? Math.min(windowHeight * HERO_SHARE, HERO_MAX) : HERO_PLAIN
  const saveLabel = saved ? t.removeFromSaved : t.save
  const onToggleSave = () => save.mutate({ id: place.id, on: !saved })

  usePlaceView(place.id)

  // Collapsing top bar: it fades in once the panel's name has scrolled under it.
  const { scrollY, onScroll, barOn, barStyle, barTop, enterStyle } = useCollapsingHeader(
    (bar) => heroHeight - OVERLAP + NAME_BOTTOM - bar,
  )
  const heroH = useSharedValue(heroHeight)
  useEffect(() => {
    heroH.value = heroHeight
  }, [heroHeight, heroH])
  // Gentle parallax and a stretch when pulled down; none under Reduce Motion.
  const heroStyle = useAnimatedStyle(() => {
    if (reduced) return {}
    const h = heroH.value
    return {
      transform: [
        {
          translateY: interpolate(
            scrollY.value,
            [-h, 0, h],
            [-h / 2, 0, h * 0.4],
            Extrapolation.CLAMP,
          ),
        },
        { scale: interpolate(scrollY.value, [-h, 0], [2, 1], Extrapolation.CLAMP) },
      ],
    }
  })

  const onHeroLayout = (e: LayoutChangeEvent) => {
    heroH.value = e.nativeEvent.layout.height
  }

  // Action bar: the primary is the best way to reach the place.
  const barBottom = Math.max(insets.bottom + space.sm, space.lg)

  return (
    <View style={styles.screen}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: barBottom + ACTION_BAR_HEIGHT + space.xxl }}
      >
        <Hero
          place={place}
          height={heroHeight}
          photo={photo}
          onPhotoError={() => setHeroFailed(true)}
          heroStyle={heroStyle}
          onLayout={onHeroLayout}
          saved={saved}
          saveLabel={saveLabel}
          onToggleSave={onToggleSave}
        />

        <Animated.View testID="place-body" style={[styles.body, enterStyle]}>
          <Glass bar radius={28} style={styles.panel}>
            {cuisine ? (
              <View testID="restaurant-cuisine" style={styles.badge}>
                <MaterialCommunityIcons name={cuisine.glyph} size={18} color={colors.brandText} />
                <Text variant="label" color="brandText" dense>
                  {cuisine.label}
                </Text>
              </View>
            ) : null}
            <Text variant="largeHeading" accessibilityRole="header">
              {name}
            </Text>
            <View
              accessible
              accessibilityLabel={[headline, caption, distance ? t.approxDistance({ distance }) : null]
                .filter(Boolean)
                .join(t.commaSeparator)}
              style={styles.statusRow}
            >
              <View style={styles.statusText}>
                <StatusText status={place.openStatus} variant="sectionHeading" />
              </View>
              {dist ? (
                <Numeral size="lg" value={dist.value} unit={dist.unit} />
              ) : distance ? (
                <Text variant="label" color="ink2">
                  {distance}
                </Text>
              ) : null}
            </View>
            {price ? (
              <View accessible accessibilityLabel={t.mealPriceA11y({ price })} style={styles.priceRow}>
                <Text variant="body" color="ink2">
                  {t.mealPriceLabel}
                </Text>
                <Text variant="headline" color="brandText">
                  {price}
                </Text>
              </View>
            ) : null}
            {features.length > 0 ? (
              <>
                <View style={styles.divider} />
                <View testID="restaurant-features" style={styles.features}>
                  {features.map((f) => (
                    <View key={f.key} accessible accessibilityLabel={f.label} style={styles.feature}>
                      <MaterialCommunityIcons name={f.icon} size={18} color={colors.brandText} />
                      <Text variant="bodySmall">{f.label}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
          </Glass>

          {menuUrl ? (
            <Section title={t.menu}>
              {menuIsImage ? (
                <MenuCard uri={menuUrl} onPress={() => setMenuOpen(true)} />
              ) : (
                <Glass
                  accessibilityLabel={t.openMenu}
                  onPress={() => Linking.openURL(menuUrl)}
                  style={styles.linkRow}
                >
                  <View style={styles.disc}>
                    <Ionicons name="open-outline" size={22} color={colors.brandText} />
                  </View>
                  <Text variant="headline" style={styles.flex}>
                    {t.openMenu}
                  </Text>
                  <Ionicons
                    name={isRTL ? 'chevron-back' : 'chevron-forward'}
                    size={18}
                    color={colors.ink3}
                  />
                </Glass>
              )}
            </Section>
          ) : null}

          {offerings ? (
            <Section title={t.offersHeading}>
              <Glass style={styles.pad}>
                <Text variant="body">{offerings}</Text>
              </Glass>
            </Section>
          ) : null}

          <Section title={t.hoursHeading}>
            <Glass style={styles.padTight}>
              <HoursSection place={place} />
            </Glass>
          </Section>

          {access.length > 0 ? (
            <View testID="place-access">
              <Section title={t.howToReachHeading}>
                <Glass style={styles.rows}>
                  {access.map((r) => (
                    <InfoRow key={r.key} icon={r.icon} title={r.text} label={r.label} />
                  ))}
                </Glass>
              </Section>
            </View>
          ) : null}

          {address ? (
            <Section title={t.addressHeading}>
              <Glass style={styles.rows}>
                <InfoRow
                  icon="location-outline"
                  title={address}
                  accessibilityLabel={t.directionsTo({ address })}
                  onPress={() => openDirections(place)}
                />
              </Glass>
            </Section>
          ) : null}

          <ClaimThisPlace
            place={place}
            frame={(row) => <Glass style={styles.rows}>{row}</Glass>}
          />

          <Text variant="caption" color="ink2">
            {t.lastUpdated({ label: relativeUpdateLabel(place.updatedAt) })}
          </Text>
        </Animated.View>
      </Animated.ScrollView>

      <PlaceTopBar
        name={name}
        saved={saved}
        onToggleSave={onToggleSave}
        visible={barOn}
        barStyle={barStyle}
        top={insets.top}
        height={barTop}
      />

      <PlaceActionBar place={place} primary={BrandButton} bottom={barBottom} margin={MARGIN} />

      {menuUrl && menuIsImage ? (
        <MenuViewer visible={menuOpen} uri={menuUrl} onClose={() => setMenuOpen(false)} />
      ) : null}
    </View>
  )
}

/** A titled block: the section title, then its glass panel. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.section}>
      <SectionHeader title={title} />
      {children}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1 },
    flex: { flex: 1 },
    body: { paddingHorizontal: MARGIN, gap: space.xxl },
    panel: { marginTop: -OVERLAP, padding: space.xl, gap: space.md },
    badge: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs + 2,
      minHeight: 32,
      paddingHorizontal: space.md,
      borderRadius: radius.pill,
      backgroundColor: t.colors.brandSoft,
    },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    statusText: { flex: 1 },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: space.md,
      minHeight: 32,
    },
    divider: { height: 1, backgroundColor: t.colors.separator, marginVertical: space.xs },
    // Read-only facts: flat tags with a small radius and no border, so they do not look like chips or switches.
    features: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    feature: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs + 2,
      minHeight: 36,
      paddingHorizontal: space.md,
      borderRadius: radius.sm,
      backgroundColor: t.colors.surface2,
    },
    section: { gap: space.md },
    pad: { padding: space.lg },
    padTight: { paddingHorizontal: space.lg, paddingVertical: space.xs },
    rows: { paddingVertical: space.xs },
    linkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 72,
      paddingHorizontal: space.lg,
    },
    disc: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.brandSoft,
    },
    topBar: {
      position: 'absolute',
      top: 0,
      start: 0,
      end: 0,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: MARGIN,
      backgroundColor: t.colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: t.colors.separator,
    },
  })
