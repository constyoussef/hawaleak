import { Linking, Pressable, StyleSheet, View } from 'react-native'
import { AppText, Toggle } from '@/components/ui'
import { setUsageEnabled } from '@/lib/usage'
import { space } from '@/theme'
import { ProfileGroup } from './ProfileGroup'
import { useUsageStore } from '@/store/useUsageStore'

export const PRIVACY_USAGE_URL = 'https://hawaleak.com/ar/privacy#usage'
const TITLE = 'إحصائيات الاستخدام'
const HELPER = 'بتساعدنا نعرف الناس في منطقتك محتاجة إيه. من غير اسمك ولا رقمك.'

/** The usage-analytics switch (ADR-049): on by default; off stops sending and deletes the install ID. */
export function UsageToggle() {
  const enabled = useUsageStore((s) => s.enabled)
  return (
    <ProfileGroup icon="lock-closed-outline" title="الخصوصية">
      <View style={styles.section}>
      <Toggle
        value={enabled}
        onChange={setUsageEnabled}
        title={{ on: TITLE, off: TITLE }}
        subtitle={{ on: HELPER, off: HELPER }}
        accessibilityLabel={TITLE}
      />
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="اعرف أكتر عن إحصائيات الاستخدام"
        onPress={() => Linking.openURL(PRIVACY_USAGE_URL).catch(() => undefined)}
        hitSlop={space.sm}
        style={styles.link}
      >
        <AppText variant="caption" color="brandText">
          اعرف أكتر
        </AppText>
      </Pressable>
      </View>
    </ProfileGroup>
  )
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  link: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
})
