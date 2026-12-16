import { Children, Fragment } from 'react'
import { View } from 'react-native'
import { space, useTheme } from '@/theme'
import { AppText, Surface } from '@/components/ui'

/** A card (titled when `title` is given) of rows with hairlines between them. Falsy children are skipped. */
export function AccountGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  const { colors } = useTheme()
  const rows = Children.toArray(children).filter(Boolean)
  if (rows.length === 0) return null
  return (
    <View style={{ gap: space.sm }}>
      {title ? (
        <AppText variant="label" tone="ink2" accessibilityRole="header" style={{ paddingHorizontal: space.xs }}>
          {title}
        </AppText>
      ) : null}
      <Surface padded={false}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 ? <View style={{ height: 1, backgroundColor: colors.separator, marginStart: 64 }} /> : null}
            {row}
          </Fragment>
        ))}
      </Surface>
    </View>
  )
}
