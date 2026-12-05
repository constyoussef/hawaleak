import { ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { ScreenTitle } from '@/components/navigation/ScreenTitle'
import { ListRow, ListSection } from '@/components/ui'
import { AppearancePicker } from '@/components/profile/AppearancePicker'
import { OwnerEntry } from '@/components/profile/OwnerEntry'
import { StaffEntry } from '@/components/profile/StaffEntry'
import { space, useThemedStyles, type Theme } from '@/theme'

export default function ProfileScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()

  return (
    <View style={styles.screen}>
      <ScreenSafeArea>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <ScreenTitle title="حسابي" />
          <View style={styles.sections}>
            <AppearancePicker />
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
    content: { paddingBottom: space.xxl },
    sections: { paddingHorizontal: space.lg, gap: space.xxl },
  })
