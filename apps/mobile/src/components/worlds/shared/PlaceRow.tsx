import { memo, useState } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native'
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
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'
import { PlaceActionsSheet } from './PlaceActionsSheet'
import { RowAction, runPlaceAction } from './RowAction'
import type { Tint } from './tint'

export interface PlaceRowProps {
  place: PublicPlace
  tint: Tint
  /** A glyph or mark before the name (36 for a category icon). */
  leading?: ReactNode
  /** Where the row goes; defaults to the place page. */
  href?: string
  /** A third line (a service line, a price band). */
  extra?: string | null
  /** An extra control after the action button (remove from saved). */
  trailing?: ReactNode
}

/**
 * A text-first place row: the name, then the status and distance on one line,
 * then the one key attribute. One quiet outlined action sits after the text
 * (call, else WhatsApp, else directions). A long press opens the full menu. The
 * action is a sibling of the pressable body, not a child (a nested pressable
 * would hide it from screen readers).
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
    <View style={styles.row}>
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
          <Text variant="headline" numberOfLines={1}>
            {name}
          </Text>
          <View style={styles.statusLine}>
            <View
              style={[
                styles.dot,
                status.tone === 'open' || status.tone === 'closingSoon'
                  ? { backgroundColor: colors[statusColor] }
                  : { borderWidth: 2, borderColor: colors[statusColor] },
              ]}
            />
            <Text variant="caption" color="ink2" numberOfLines={1} style={styles.statusText}>
              <Text variant="label" color={statusColor}>
                {status.text}
              </Text>
              {distance ? ` · ${distance}` : ''}
            </Text>
          </View>
          {line3 ? (
            <Text variant="caption" color="ink2" numberOfLines={1}>
              {line3}
            </Text>
          ) : null}
        </View>
      </AnimatedPressable>
      <RowAction place={place} name={name} tint={tint} />
      {trailing}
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

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 64,
      paddingVertical: space.sm,
      paddingHorizontal: space.lg,
    },
    body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
    texts: { flex: 1 },
    statusLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm - 2 },
    statusText: { flexShrink: 1 },
    dot: { width: 8, height: 8, borderRadius: 4 },
  })
