import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { useTabBarInset } from '@/components/navigation/TabBar'
import { AppText, ListRow } from '@/components/ui'
import { AccountGroup } from '@/components/profile/AccountGroup'
import { OwnerWork, StaffWork } from '@/components/profile/ActivitySection'
import { HelpSection } from '@/components/profile/HelpSection'
import { OwnerEntry } from '@/components/profile/OwnerEntry'
import { PrivacySection } from '@/components/profile/PrivacySection'
import { ProfileGroup } from '@/components/profile/ProfileGroup'
import { ProfileHeader } from '@/components/profile/ProfileHeader'
import { ProfileTiles } from '@/components/profile/ProfileTiles'
import { SavedSection } from '@/components/profile/SavedSection'
import { StaffEntry } from '@/components/profile/StaffEntry'
import { VersionFooter } from '@/components/profile/VersionFooter'
import { useAccountStrings } from '@/i18n/account'
import { space, useThemedStyles, type Theme } from '@/theme'

/**
 * أنت (You): header, staff workspace, quick tiles, saved places, the owner bridge, settings,
 * help, account (sign out / delete). Only real, wired entries show.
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
            <StaffWork />
            <ProfileTiles />
            <SavedSection margin={margin} />
            <OwnerWork />
            <OwnerEntry />
            <PrivacySection />
            <HelpSection />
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
            <AccountGroup />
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
