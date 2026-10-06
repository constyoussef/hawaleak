import { StyleSheet, Text, View } from 'react-native'
import { ScreenSafeArea } from '@/components/layout/ScreenSafeArea'
import { Header } from '@/components/Header'
import { WashBackground } from '@/components/glass'
import { useThemedStyles, type Theme } from '@/theme'

export default function SavedScreen() {
  const styles = useThemedStyles(makeStyles)

  return (
    <WashBackground>
      <ScreenSafeArea bottom style={styles.container}>
        <Header />
        <View style={styles.content}>
          <Text style={styles.title}>المحفوظات</Text>
          <Text style={styles.subtitle}>أماكنك المفضلة وقوائم الحفظ الخاصة بك</Text>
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
    },
    title: {
      color: t.colors.ink,
      fontSize: 22,
      fontWeight: '800',
      marginBottom: 8,
    },
    subtitle: {
      color: t.colors.ink2,
      fontSize: 14,
      textAlign: 'center',
    },
  })
