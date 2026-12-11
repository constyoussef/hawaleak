import { Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space, useTheme } from '@/theme'
import { AppText, Button, TextField } from '@/components/ui'
import { useDevSession } from '@/store/useDevSession'

/** Sign-in is laid out but disabled: the API has no business audience yet (P4 proper). No network call. */
export default function SignIn() {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const setSignedIn = useDevSession((s) => s.setSignedIn)
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: 'center',
        gap: space.lg,
        padding: space.xxl,
        paddingTop: insets.top + space.xxl,
        paddingBottom: insets.bottom + space.xxl,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <AppText variant="largeHeading" center>
        حواليك بيزنس
      </AppText>
      <View style={{ gap: space.md }}>
        <TextField label="رقم الموبايل" disabled keyboardType="phone-pad" />
        <TextField label="كلمة السر" disabled secureTextEntry />
      </View>
      <Button label="تسجيل الدخول" disabled />
      <AppText variant="bodySmall" tone="ink2" center>
        تسجيل الدخول قريباً
      </AppText>
      {__DEV__ ? (
        <Pressable accessibilityRole="button" onPress={() => setSignedIn(true)}>
          <AppText variant="label" tone="brand" center>
            معاينة التطبيق (تطوير)
          </AppText>
        </Pressable>
      ) : null}
    </ScrollView>
  )
}
