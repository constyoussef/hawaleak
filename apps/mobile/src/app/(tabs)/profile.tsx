import { StyleSheet, Text, View } from 'react-native'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { Header } from '@/components/Header'
import { WashBackground } from '@/components/glass'
import { AppearancePicker } from '@/components/profile/AppearancePicker'
import { StaffEntry } from '@/components/profile/StaffEntry'
import { useThemedStyles, type Theme } from '@/theme'

export default function ProfileScreen() {
  const styles = useThemedStyles(makeStyles)

  return (
    <WashBackground>
      <ScreenSafeArea bottom style={styles.container}>
        <Header />
        <View style={styles.content}>
          <Text style={styles.title}>حسابي</Text>
          <Text style={styles.subtitle}>إعدادات الحساب والملف الشخصي</Text>
          <AppearancePicker />
          <StaffEntry />
        </View>
      </ScreenSafeArea>
    </WashBackground>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    content: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
      gap: 8,
    },
    title: {
      color: t.colors.ink,
      fontSize: 22,
      fontWeight: '800',
    },
    subtitle: {
      color: t.colors.ink2,
      fontSize: 14,
      textAlign: 'center',
      marginBottom: 24,
    },
  })
