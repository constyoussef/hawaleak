import { StyleSheet, View } from 'react-native'
import type { OpenStatus } from '@hawaleak/types'
import type { LocaleCode } from '@hawaleak/i18n'
import { Text, type TextColor } from '@/components/ui'
import { statusHeadline } from '@/lib/format'
import { worldsSharedCatalogue } from '@/i18n/worldsShared'
import { radius, space, useTheme, type TypeVariant } from '@/theme'

const STATUS_COLOR: Record<string, TextColor> = {
  open: 'open',
  closingSoon: 'closingSoon',
  closed: 'closed',
}

/** The text colour of a status tone (closing soon stays amber, unknown stays grey). */
export const statusColor = (tone: string): TextColor => STATUS_COLOR[tone] ?? 'closed'

export interface StatusTextProps {
  status: OpenStatus | null | undefined
  /** Type of the status word. */
  variant?: TypeVariant
}

/**
 * The status as two short lines: a dot and the answer in the status colour
 * ("Open now"), then the "until when" caption in ink2. Same wording as the
 * rest of the app (statusHeadline); nothing invented.
 */
export function StatusText({ status, variant = 'label' }: StatusTextProps) {
  const { colors } = useTheme()
  const { headline, caption, tone } = statusHeadline(status)
  const color: TextColor = STATUS_COLOR[tone] ?? 'closed'
  const hollow = tone === 'closed' || tone === 'unknown'
  return (
    <View style={styles.status}>
      <View style={styles.line}>
        <View
          style={[
            styles.dot,
            hollow
              ? { borderWidth: 2, borderColor: colors[color] }
              : { backgroundColor: colors[color] },
          ]}
        />
        <Text
          variant={variant}
          color={color}
          numberOfLines={1}
          style={styles.shrink}
        >
          {headline}
        </Text>
      </View>
      {caption ? (
        <Text variant="caption" color="ink2" numberOfLines={2}>
          {caption}
        </Text>
      ) : null}
    </View>
  )
}

/** The words a screen reader says for a place's status ("Open now, closes 11:00 PM"). */
export function statusSpeech(status: OpenStatus | null | undefined, locale: LocaleCode = 'ar'): string {
  const { headline, caption } = statusHeadline(status)
  const t = worldsSharedCatalogue.bind(locale)
  return [headline, caption].filter(Boolean).join(t.commaSeparator)
}

const styles = StyleSheet.create({
  status: { gap: space.hair },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  shrink: { flexShrink: 1 },
})
