import { View } from 'react-native'
import { AppText } from './AppText'

/** The one big fact on a screen: white lead line, accent line below (display, 40 pt). */
export function HeroTitle({ lead, accent }: { lead: string; accent: string }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={`${lead} ${accent}`}>
      <AppText variant="display">{lead}</AppText>
      <AppText variant="display" tone="brand">
        {accent}
      </AppText>
    </View>
  )
}
