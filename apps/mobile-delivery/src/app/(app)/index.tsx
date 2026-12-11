import { View } from 'react-native'
import { AppText, EmptyState, Screen, Surface, Toggle } from '@/components/ui'
import { space } from '@/theme'

/** Inert in P4.0: availability is not wired and no task is ever shown. */
export default function HomeScreen() {
  return (
    <Screen>
      <Surface
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}
      >
        <View style={{ flex: 1, gap: space.xs }}>
          <AppText variant="headline">متاح لاستلام الطلبات</AppText>
          <AppText variant="caption" tone="ink3">
            قريباً
          </AppText>
        </View>
        <Toggle label="متاح لاستلام الطلبات" value={false} disabled />
      </Surface>
      <View style={{ gap: space.sm }}>
        <AppText variant="sectionHeading">مهمتك الحالية</AppText>
        <Surface>
          <EmptyState icon="bicycle-outline" title="هنا هتظهر المهمة اللي معاك" />
        </Surface>
      </View>
    </Screen>
  )
}
