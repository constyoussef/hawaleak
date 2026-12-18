import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { useTabBarInset } from '@/components/navigation/TabBar'
import { AppText, ListRow } from '@/components/ui'
import { ActivitySection } from '@/components/profile/ActivitySection'
import { AboutSection } from '@/components/profile/AboutSection'
import { AppearancePicker } from '@/components/profile/AppearancePicker'
import { LogoutRow } from '@/components/profile/LogoutRow'
import { OwnerEntry } from '@/components/profile/OwnerEntry'
import { PrivacySection } from '@/components/profile/PrivacySection'
import { ProfileGroup } from '@/components/profile/ProfileGroup'
import { ProfileHeader } from '@/components/profile/ProfileHeader'
import { SavedSection } from '@/components/profile/SavedSection'
import { StaffEntry } from '@/components/profile/StaffEntry'
import { SupportSection } from '@/components/profile/SupportSection'
import { VersionFooter } from '@/components/profile/VersionFooter'
import { useAccountStrings } from '@/i18n/account'
import { space, useThemedStyles, type Theme } from '@/theme'

/**
 * أنت (You): header, saved places, activity/work (when there is a session), the owner bridge,
 * preferences, privacy, help, about, sign out. Only real, wired entries show.
 */
export default function ProfileScreen() {
  const account = useAccountStrings()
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
          <AppText variant="largeHeading" accessibilityRole="header">
            {account.title}
          </AppText>
          <ProfileHeader />
          <View style={styles.sections}>
            <SavedSection />
            <ActivitySection />
            <OwnerEntry />
            <AppearancePicker />
            <PrivacySection />
            <SupportSection />
            <AboutSection />
            {__DEV__ ? (
              <ProfileGroup title="Dev">
                <ListRow
                  icon="color-palette-outline"
                  title="Design gallery"
                  chevron
                  onPress={() => router.push('/dev-gallery')}
                />
              </ProfileGroup>
            ) : null}
            <LogoutRow />
          </View>
          <StaffEntry />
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
