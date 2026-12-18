import { I18nManager, ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { AppText, IconButton } from '@/components/ui'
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
        <View style={styles.bar}>
          <IconButton
            icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
            iconSize={24}
            accessibilityLabel={account.privacy.back}
            onPress={() => router.back()}
          />
          <AppText variant="largeHeading" accessibilityRole="header" style={styles.title}>
            {account.privacy.usageTitle}
          </AppText>
        </View>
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
    bar: {
      alignItems: 'flex-start',
      gap: space.xs,
      paddingHorizontal: space.md,
      paddingTop: space.sm,
      paddingBottom: space.sm,
    },
    title: { alignSelf: 'stretch', paddingHorizontal: space.xs },
    content: { paddingHorizontal: space.xl, paddingTop: space.md },
  })
