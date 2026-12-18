import { Ionicons } from '@expo/vector-icons'
import { ListRow } from '@/components/ui'
import { useTheme } from '@/theme'
import { RowIcon } from './RowIcon'

/** A tappable account-tab row: icon container, title, optional note and value, chevron (or an "opens elsewhere" glyph). */
export function NavRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
  external = false,
  destructive = false,
  solid = false,
}: {
  icon: keyof typeof Ionicons.glyphMap
  title: string
  subtitle?: string
  value?: string
  onPress: () => void
  /** Opens another app or the browser: shows an arrow-out glyph instead of a chevron. */
  external?: boolean
  destructive?: boolean
  /** Solid brand icon tile. */
  solid?: boolean
}) {
  const { colors } = useTheme()
  return (
    <ListRow
      leading={<RowIcon name={icon} tone={destructive ? 'danger' : 'brand'} solid={solid} />}
      compact
      title={title}
      subtitle={subtitle}
      value={value}
      destructive={destructive}
      chevron={!external}
      trailing={external ? <Ionicons name="open-outline" size={16} color={colors.ink3} /> : undefined}
      onPress={onPress}
    />
  )
}
