import { ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { HeaderBar } from '@/components/navigation/AppHeader'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { ProfileGroup } from '@/components/profile/ProfileGroup'
import { UsageToggle } from '@/components/profile/UsageToggle'
import { useAccountStrings } from '@/i18n/account'
import { space, useThemedStyles, type Theme } from '@/theme'

/** مشاركة بيانات الاستخدام (ADR-049): the switch, what is collected and the privacy-policy link. */
export default function UsageScreen() {
  const account = useAccountStrings()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const insets = useSafeAreaInsets()
  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        <HeaderBar
          onBack={() => router.back()}
          backLabel={account.privacy.back}
          title={account.privacy.usageTitle}
        />
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
          showsVerticalScrollIndicator={false}
        >
          <ProfileGroup>
            <UsageToggle />
          </ProfileGroup>
        </ScrollView>
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: { paddingHorizontal: space.xl, paddingTop: space.md },
  })
