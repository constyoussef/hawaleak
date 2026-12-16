import { View } from 'react-native'
import { AppText, Banner, Surface } from '@/components/ui'
import { space } from '@/theme'

/** One card of the branch hub: title, the form, and the save feedback. */
export function Section({
  title,
  hint,
  error,
  saved,
  children,
}: {
  title: string
  hint?: string
  error?: string | null
  saved?: string | null
  children: React.ReactNode
}) {
  return (
    <Surface style={{ gap: space.md }}>
      <View style={{ gap: 2 }}>
        <AppText variant="sectionHeading" accessibilityRole="header">
          {title}
        </AppText>
        {hint ? (
          <AppText variant="caption" tone="ink2">
            {hint}
          </AppText>
        ) : null}
      </View>
      {children}
      {error ? <Banner variant="warning" message={error} /> : null}
      {saved && !error ? <Banner variant="success" message={saved} /> : null}
    </Surface>
  )
}

export interface SectionProps {
  place: import('@hawaleak/types').OwnerPlace
  onPlace: (p: import('@hawaleak/types').OwnerPlace) => void
  canEdit: boolean
}
