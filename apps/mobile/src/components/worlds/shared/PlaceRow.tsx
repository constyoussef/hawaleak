import { memo, useState } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { PublicPlace } from '@hawaleak/types'
import { Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { useCategories } from '@/hooks/useCategories'
import { definitionsFor, placeCategory } from '@/lib/categories'
import { displayName, distanceParts, keyAttribute, openStatusLabel, statusSaysOpen24h } from '@/lib/format'
import { haptics } from '@/lib/haptics'
import { useWorldsSharedStrings } from '@/i18n/worldsShared'
import { useSavedStore } from '@/store/useSavedStore'
import { FONT, radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { PlaceActionsSheet } from './PlaceActionsSheet'
import { runPlaceAction, type RowActionKind } from './placeActions'
import type { Tint } from './tint'

export interface PlaceRowProps {
  place: PublicPlace
  tint: Tint
  /** An optional glyph or mark at the start of the top row (the card no longer shows a category icon). */
  leading?: ReactNode
  /** Where the row goes; defaults to the place page. */
  href?: string
  /** A third line (a service line, a price band). */
  extra?: string | null
  /** An extra control after the distance badge (remove from saved). */
  trailing?: ReactNode
}

/** One of the two card buttons: a solid brand primary, or a quiet outlined secondary. */
function CardButton({
  kind,
  icon,
  label,
  a11yLabel,
  primary,
  onPress,
}: {
  kind: RowActionKind
  icon: keyof typeof Ionicons.glyphMap
  label: string
  a11yLabel: string
  primary: boolean
  onPress: () => void
}) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const { handlers, animatedStyle } = useAnimatedPress()
  const fg = primary ? colors.onBrand : colors.ink
  return (
    <AnimatedPressable
      testID={`place-action-${kind}`}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      onPress={onPress}
      {...handlers}
      style={[styles.button, primary ? styles.primary : styles.secondary, animatedStyle]}
    >
      <Ionicons name={icon} size={18} color={fg} />
      <Text
        variant="label"
        numberOfLines={1}
        style={{ color: fg, fontFamily: primary ? FONT.bold : FONT.semibold }}
      >
        {label}
      </Text>
    </AnimatedPressable>
  )
}

/**
 * A place card: category line, name and status on the start side, a distance
 * badge on the end side, then a row of actions (a solid call, else WhatsApp,
 * plus an outlined directions button that fills the row when there is no
 * primary). A long press opens the full menu. The buttons are siblings of the
 * pressable body, not children (a nested pressable would hide them from screen
 * readers).
 */
export const PlaceRow = memo(function PlaceRow({ place, tint, leading, href, extra, trailing }: PlaceRowProps) {
  const styles = useThemedStyles(makeStyles)
  const { colors } = useTheme()
  const router = useRouter()
  const t = useWorldsSharedStrings()
  const { handlers, animatedStyle } = useAnimatedPress()
  const [menu, setMenu] = useState<'closed' | 'open' | 'shown'>('closed')
  const defs = definitionsFor(useCategories(), placeCategory(place).id)
  const saved = useSavedStore((s) => !!s.saved[place.id])
  const name = displayName(place)
  const parts = place.distanceKm !== undefined ? distanceParts(place.distanceKm) : null
  const distance = parts ? `⁦${parts.value}⁩ ${parts.unit}` : null
  const status = openStatusLabel(place.openStatus)
  const statusColor = status.tone === 'open' ? 'open' : status.tone === 'closingSoon' ? 'closingSoon' : 'closed'
  const base = extra === undefined ? keyAttribute(place, defs, undefined, { skip24h: statusSaysOpen24h(place) }) : extra
  const line3 = [base, !distance && place.district && !base?.includes(place.district) ? place.district : null]
    .filter(Boolean)
    .join(' · ')
  const primary: RowActionKind | null = place.phone ? 'call' : place.whatsapp ? 'whatsapp' : null
  const details = () => router.push(href ?? `/place/${place.id}`)
  const openMenu = () => {
    haptics.light()
    setMenu('open')
  }
  const actions = [
    ...(place.phone ? [{ name: 'call', label: t.call }] : []),
    ...(place.whatsapp ? [{ name: 'whatsapp', label: t.whatsapp }] : []),
    { name: 'directions', label: t.directions },
    { name: 'save', label: saved ? t.removeFromSaved : t.save },
    { name: 'details', label: t.openDetails },
  ]
  const onAction = (e: AccessibilityActionEvent) => {
    const n = e.nativeEvent.actionName
    if (n === 'call' || n === 'whatsapp' || n === 'directions') void runPlaceAction(n, place)
    else if (n === 'details') details()
    else if (n === 'save') setMenu('open')
  }
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel={[name, status.text, distance, line3].filter(Boolean).join(t.commaSeparator)}
          accessibilityHint={t.rowActionsHint}
          accessibilityActions={actions}
          onAccessibilityAction={onAction}
          onPress={details}
          onLongPress={openMenu}
          {...handlers}
          style={[styles.body, animatedStyle]}
        >
          {leading}
          <View style={styles.texts}>
            {line3 ? (
              <View style={styles.categoryLine}>
                <View style={[styles.categoryDot, { backgroundColor: tint.fg }]} />
                <Text variant="caption" color="ink2" numberOfLines={1} style={styles.categoryText}>
                  {line3}
                </Text>
              </View>
            ) : null}
            <Text variant="headline" numberOfLines={1} style={styles.name}>
              {name}
            </Text>
            <Text variant="caption" color={statusColor} numberOfLines={1} style={styles.status}>
              {status.text}
            </Text>
          </View>
          {distance ? (
            <View style={styles.badge}>
              <Ionicons name="location-outline" size={14} color={colors.ink2} />
              <Text variant="caption" color="ink2" numberOfLines={1} style={styles.badgeText}>
                {distance}
              </Text>
            </View>
          ) : null}
        </AnimatedPressable>
        {trailing}
      </View>
      <View style={styles.actions}>
        {primary ? (
          <CardButton
            kind={primary}
            primary
            icon={primary === 'call' ? 'call' : 'logo-whatsapp'}
            label={primary === 'call' ? t.call : t.whatsapp}
            a11yLabel={primary === 'call' ? t.callPlaceA11y({ name }) : t.whatsappPlaceA11y({ name })}
            onPress={() => void runPlaceAction(primary, place)}
          />
        ) : null}
        <CardButton
          kind="directions"
          primary={false}
          icon="navigate-outline"
          label={t.directions}
          a11yLabel={t.directionsTo({ name })}
          onPress={() => void runPlaceAction('directions', place)}
        />
      </View>
      {menu !== 'closed' ? (
        <PlaceActionsSheet
          place={place}
          name={name}
          visible={menu === 'open'}
          onClose={() => setMenu('shown')}
          onOpenDetails={details}
        />
      ) : null}
    </View>
  )
})

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    card: {
      gap: space.md - 2,
      padding: 14,
      borderRadius: 18,
      backgroundColor: t.colors.surface,
      // Light: the app's card border and shadow (as Surface); dark: flat, no border.
      ...(t.scheme === 'light' ? { borderWidth: 1, borderColor: t.colors.separator, ...t.elevation.card } : null),
    },
    top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
    texts: { flex: 1 },
    categoryLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm - 2 },
    categoryDot: { width: 8, height: 8, borderRadius: 4 },
    categoryText: { flexShrink: 1, fontFamily: FONT.semibold },
    name: { fontFamily: FONT.bold },
    status: { fontFamily: FONT.semibold },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
      height: 28,
      paddingHorizontal: 10,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface2,
    },
    badgeText: { fontFamily: FONT.semibold },
    actions: { flexDirection: 'row', gap: space.sm },
    button: {
      flex: 1,
      height: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm - 2,
      borderRadius: 12,
    },
    primary: { backgroundColor: t.colors.brand },
    secondary: { borderWidth: 1, borderColor: t.colors.separator, backgroundColor: 'transparent' },
  })
