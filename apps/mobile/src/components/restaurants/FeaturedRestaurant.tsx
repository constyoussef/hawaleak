import { useState } from 'react'
import { Image, Linking, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { Numeral, Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { callPlace } from '@/lib/contact'
import { displayName, distanceParts, formatDistance } from '@/lib/format'
import { isImageUrl } from '@/lib/media'
import { GLASS, radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { BrandButton } from '@/components/worlds/shared/BrandButton'
import { Glass } from '@/components/worlds/shared/Glass'
import { linear } from '@/theme/gradients'
import { useLocale } from '@hawaleak/i18n'
import { useRestaurantsStrings } from '@/i18n/restaurants'
import { MenuViewer } from './MenuViewer'
import { StatusText, statusSpeech } from '@/components/worlds/shared/StatusText'
import { placeHref } from './href'

export interface FeaturedRestaurantProps {
  place: PublicPlace
  /** The list was sorted by the user's position: "Nearest & open". */
  usedLocation: boolean
}

/** Card height; grows with the text if the user scales fonts up. */
const HEIGHT = 340
/** Room the button row needs under the text. */
const BUTTONS = 48

/** A restaurant is featured only when it is open now and has a cover photo (the screen decides; this just draws). */
export function FeaturedRestaurant({ place, usedLocation }: FeaturedRestaurantProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const { locale } = useLocale()
  const t = useRestaurantsStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const [failed, setFailed] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const name = displayName(place)
  const distance = place.distanceKm !== undefined ? formatDistance(place.distanceKm) : null
  const parts = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const phone = place.phone
  const menuUrl = place.menuUrl
  const menuIsImage = isImageUrl(menuUrl)
  const hasButtons = !!phone || !!menuUrl

  const openMenu = () => {
    if (!menuUrl) return
    if (menuIsImage) setMenuOpen(true)
    else Linking.openURL(menuUrl)
  }

  return (
    <View testID="featured-restaurant" style={styles.card}>
      <AnimatedPressable
        accessibilityRole="button"
        accessibilityLabel={[
          name,
          statusSpeech(place.openStatus, locale),
          distance ? t.approxDistance({ distance }) : null,
        ]
          .filter(Boolean)
          .join(t.commaSeparator)}
        onPress={() => router.push(placeHref(place.id))}
        {...handlers}
        style={[styles.body, animatedStyle]}
      >
        {!failed ? (
          <Image
            source={{ uri: place.coverImage! }}
            resizeMode="cover"
            onError={() => setFailed(true)}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        {/* Canvas scrim: the top ~40% is clear photo; the name, status and buttons sit in the lower part where it is at least ~75% canvas, so they pass AA over any photo. */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.scrim]} />
        <Glass bar radius={radius.pill} style={styles.kicker}>
          <Ionicons name="flame" size={14} color={colors.brandText} />
          <Text variant="label" color="brandText" dense numberOfLines={1}>
            {usedLocation ? t.nearestAndOpen : t.openNow}
          </Text>
        </Glass>
        <View style={[styles.text, hasButtons && styles.textAboveButtons]}>
          <Text variant="heading" numberOfLines={1}>
            {name}
          </Text>
          <View style={styles.statusRow}>
            <View style={styles.statusText}>
              <StatusText status={place.openStatus} />
            </View>
            {parts ? <Numeral value={parts.value} unit={parts.unit} /> : null}
          </View>
        </View>
      </AnimatedPressable>

      {hasButtons ? (
        <View style={styles.buttons}>
          {phone ? (
            <BrandButton
              label={t.call}
              icon="call"
              size="md"
              accessibilityLabel={t.callPlaceA11y({ name })}
              onPress={() => callPlace(phone, place.id)}
              style={styles.button}
            />
          ) : null}
          {menuUrl ? (
            <Glass
              strong
              radius={radius.pill}
              accessibilityLabel={t.menuForPlaceA11y({ name })}
              onPress={openMenu}
              style={[styles.button, styles.menuButton]}
            >
              <Ionicons name="restaurant-outline" size={20} color={colors.ink} />
              <Text variant="label" dense numberOfLines={1}>
                {t.menu}
              </Text>
            </Glass>
          ) : null}
        </View>
      ) : null}

      {menuUrl && menuIsImage ? (
        <MenuViewer visible={menuOpen} uri={menuUrl} onClose={() => setMenuOpen(false)} />
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      borderRadius: radius.xl + space.xs,
      overflow: 'hidden',
      backgroundColor: t.colors.surface2,
      borderWidth: 1,
      borderColor: GLASS.border,
    },
    body: { minHeight: HEIGHT, padding: space.lg, justifyContent: 'space-between' },
    scrim: {
      experimental_backgroundImage: linear('to bottom', [
        [GLASS.scrim[0], '36%'],
        [GLASS.scrim[1], '48%'],
        [GLASS.scrim[2], '60%'],
      ]),
    },
    kicker: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs + 2,
      minHeight: 32,
      paddingHorizontal: space.md,
    },
    text: { gap: space.xs, paddingTop: space.xl },
    textAboveButtons: { paddingBottom: BUTTONS + space.md },
    statusRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md },
    statusText: { flex: 1 },
    buttons: {
      position: 'absolute',
      bottom: space.lg,
      start: space.lg,
      end: space.lg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
    },
    button: { minWidth: 120 },
    menuButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
      minHeight: BUTTONS,
      paddingHorizontal: space.xl,
    },
  })
