import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { useTabBarInset } from '@/components/navigation/TabBar'
import { AppText, ListRow, ListSection } from '@/components/ui'
import { AppearancePicker } from '@/components/profile/AppearancePicker'
import { UsageToggle } from '@/components/profile/UsageToggle'
import { OwnerEntry } from '@/components/profile/OwnerEntry'
import { StaffEntry } from '@/components/profile/StaffEntry'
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
          <View style={styles.sections}>
            <AppearancePicker />
            <UsageToggle />
            <View style={styles.hairline} />
            <OwnerEntry />
            <StaffEntry />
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
          </View>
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
    hairline: { height: 1, backgroundColor: t.colors.hairline },
  })
