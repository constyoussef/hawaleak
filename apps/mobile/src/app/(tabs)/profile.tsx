import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { useTabBarInset } from '@/components/navigation/TabBar'
import { AppText, ListRow, ListSection } from '@/components/ui'
import { AppearancePicker } from '@/components/profile/AppearancePicker'
import { UsageToggle } from '@/components/profile/UsageToggle'
import { OwnerEntry } from '@/components/profile/OwnerEntry'
import { StaffEntry } from '@/components/profile/StaffEntry'
import { ProfileHeader } from '@/components/profile/ProfileHeader'
import { AboutSection } from '@/components/profile/AboutSection'
import { LogoutRow } from '@/components/profile/LogoutRow'
import { VersionFooter } from '@/components/profile/VersionFooter'
import { space, useThemedStyles, type Theme } from '@/theme'

export default function ProfileScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const tabInset = useTabBarInset()
  const { width } = useWindowDimensions()
  const margin = width >= 360 ? space.xl : space.lg

  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingHorizontal: margin, paddingBottom: tabInset }]}
          showsVerticalScrollIndicator={false}
        >
          <AppText variant="display" accessibilityRole="header">
            حسابي
          </AppText>
          <ProfileHeader />
          <View style={styles.sections}>
            <AppearancePicker />
            <UsageToggle />
            <OwnerEntry />
            <StaffEntry />
            <AboutSection />
            {__DEV__ ? (
              <ListSection header="Dev">
                <ListRow
                  icon="color-palette-outline"
                  title="Design gallery"
                  chevron
                  onPress={() => router.push('/dev-gallery')}
                />
              </ListSection>
            ) : null}
            <LogoutRow />
          </View>
          <VersionFooter />
        </ScrollView>
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    content: { paddingTop: space.md, gap: space.lg },
    sections: { gap: space.xl },
  })
