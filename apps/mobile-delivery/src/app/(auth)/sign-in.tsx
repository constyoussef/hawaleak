import { Pressable, View } from 'react-native'
import { AppText, Button, Screen, TextField } from '@/components/ui'
import { space, useTheme } from '@/theme'
import { useDevSession } from '@/store/useDevSession'

/** Inert in P4.0: every control is disabled and nothing touches the network. */
export default function SignInScreen() {
  const { colors } = useTheme()
  const setSignedIn = useDevSession((s) => s.setSignedIn)
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ gap: space.xl, paddingTop: space.giant }}>
        <AppText variant="largeHeading" center>
          حواليك دليفري
        </AppText>
        <View style={{ gap: space.lg }}>
          <TextField label="رقم الموبايل" disabled keyboardType="phone-pad" />
          <Button label="ابعت الكود" disabled />
          <TextField label="الكود" disabled keyboardType="number-pad" />
        </View>
        <AppText variant="bodySmall" tone="ink2" center>
          تسجيل دخول المندوبين قريباً
        </AppText>
        {__DEV__ ? (
          <Pressable accessibilityRole="link" onPress={() => setSignedIn(true)}>
            <AppText variant="label" center style={{ color: colors.brandText }}>
              معاينة التطبيق (تطوير)
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </Screen>
  )
}
