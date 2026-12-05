import { StyleSheet, View } from 'react-native'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { Header } from '@/components/Header'
import { useRouter } from 'expo-router'
import { AppText, Button } from '@/components/ui'
import { AppearancePicker } from '@/components/profile/AppearancePicker'
import { OwnerEntry } from '@/components/profile/OwnerEntry'
import { StaffEntry } from '@/components/profile/StaffEntry'
import { space, useThemedStyles, type Theme } from '@/theme'

export default function ProfileScreen() {
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()

  return (
    <View style={styles.screen}>
      <ScreenSafeArea bottom style={styles.container}>
        <Header />
        <View style={styles.content}>
          <AppText variant="title">حسابي</AppText>
          <AppText variant="label" color="ink2" style={styles.subtitle}>
            إعدادات الحساب والملف الشخصي
          </AppText>
          <AppearancePicker />
          <OwnerEntry />
          <StaffEntry />
          {__DEV__ ? (
            <Button
              variant="plain"
              label="Design gallery (dev)"
              onPress={() => router.push('/dev-gallery')}
            />
          ) : null}
        </View>
      </ScreenSafeArea>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.colors.canvas },
    container: {
      flex: 1,
    },
    content: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: space.xl,
      gap: space.sm,
    },
    subtitle: {
      textAlign: 'center',
      marginBottom: space.xxl,
    },
  })
