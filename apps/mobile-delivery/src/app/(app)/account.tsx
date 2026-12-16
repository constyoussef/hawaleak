import { Pressable, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { AppText, Button, Screen, Surface } from '@/components/ui'
import { accountSecurity } from '@/i18n/accountSecurity'
import { JS_BUILD, versionLabel } from '@/lib/appVersion'
import { logout } from '@/lib/auth'
import { callNumber, openWhatsApp, SUPPORT_PHONE } from '@/lib/maps'
import { STR } from '@/lib/strings'
import { useRiderStore } from '@/store/useRiderStore'
import { radius, space, useTheme, useThemePreference, type ThemePreference } from '@/theme'

const CHOICES: { value: ThemePreference; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'system', label: STR.themeAuto, icon: 'phone-portrait-outline' },
  { value: 'light', label: STR.themeDay, icon: 'sunny-outline' },
  { value: 'dark', label: STR.themeNight, icon: 'moon-outline' },
]

/** A dot and a word: never colour alone. */
function StatusPill({ status, available }: { status: string; available: boolean }) {
  const { colors } = useTheme()
  const active = status === 'ACTIVE'
  const tint = active ? (available ? colors.open : colors.ink3) : status === 'SUSPENDED' ? colors.danger : colors.closingSoon
  const label = active ? (available ? STR.statusOnline : STR.statusOffline) : status === 'SUSPENDED' ? STR.statusSuspended : STR.statusPending
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: space.sm,
        paddingHorizontal: space.md,
        minHeight: 36,
        borderRadius: 18,
        borderWidth: 2,
        borderColor: tint,
      }}
    >
      <View
        style={{
          width: 12,
          height: 12,
          borderRadius: 6,
          borderWidth: 2,
          borderColor: tint,
          backgroundColor: active && available ? tint : 'transparent',
        }}
      />
      <AppText variant="label" style={{ color: tint }}>
        {label}
      </AppText>
    </View>
  )
}

function Appearance() {
  const { colors } = useTheme()
  const preference = useThemePreference((s) => s.preference)
  const setPreference = useThemePreference((s) => s.setPreference)
  return (
    <Surface style={{ gap: space.md }}>
      <AppText variant="sectionHeading">{STR.themeTitle}</AppText>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {CHOICES.map((c) => {
          const on = preference === c.value
          return (
            <Pressable
              key={c.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={c.label}
              onPress={() => setPreference(c.value)}
              style={{
                flex: 1,
                minHeight: 80,
                alignItems: 'center',
                justifyContent: 'center',
                gap: space.xs,
                paddingHorizontal: space.xs,
                borderRadius: radius.lg,
                borderWidth: 2,
                borderColor: on ? colors.brandEdge : colors.separator,
                backgroundColor: on ? colors.brandSoft : colors.surface2,
              }}
            >
              <Ionicons name={c.icon} size={24} color={on ? colors.brandText : colors.ink2} />
              <AppText variant="label" tone={on ? 'brand' : 'ink2'} center>
                {c.label}
              </AppText>
            </Pressable>
          )
        })}
      </View>
    </Surface>
  )
}

function Support() {
  return (
    <Surface style={{ gap: space.md }}>
      <AppText variant="sectionHeading">{STR.supportTitle}</AppText>
      {SUPPORT_PHONE ? (
        <View style={{ gap: space.sm }}>
          <Button label={STR.supportCall} icon="call" variant="secondary" onPress={() => void callNumber(SUPPORT_PHONE)} />
          <Button label={STR.supportWhatsApp} icon="logo-whatsapp" variant="secondary" onPress={() => void openWhatsApp(SUPPORT_PHONE)} />
        </View>
      ) : (
        <AppText variant="body" tone="ink2">
          {STR.supportMissing}
        </AppText>
      )}
    </Surface>
  )
}

function Security() {
  const router = useRouter()
  return (
    <Surface style={{ gap: space.md }}>
      <AppText variant="sectionHeading">{accountSecurity.section.title}</AppText>
      <View style={{ gap: space.sm }}>
        <Button
          label={accountSecurity.section.changePassword}
          icon="key-outline"
          variant="secondary"
          onPress={() => router.push('/account-password')}
        />
        <Button
          label={accountSecurity.section.deleteAccount}
          icon="trash-outline"
          variant="danger"
          onPress={() => router.push('/delete-account')}
        />
      </View>
    </Surface>
  )
}

export default function AccountScreen() {
  const { colors } = useTheme()
  const profile = useRiderStore((s) => s.profile)
  const name = profile?.displayName
  return (
    <Screen
      footer={
        <>
          <Button label={STR.signOut} variant="secondary" onPress={() => void logout()} />
          <AppText variant="caption" tone="ink2" center testID="version-footer">
            {versionLabel(Constants.expoConfig?.version, JS_BUILD)}
          </AppText>
        </>
      }
    >
      <View style={{ gap: space.md, paddingVertical: space.lg }}>
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: 36,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.brand,
            shadowColor: colors.brand,
            shadowOpacity: 0.6,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 0 },
          }}
        >
          <AppText variant="heading" tone="onBrand">
            {(name ?? '').trim().charAt(0) || '—'}
          </AppText>
        </View>
        <AppText variant="display" accessibilityRole="header" numberOfLines={2}>
          {name ?? '—'}
        </AppText>
        {profile ? <StatusPill status={profile.status} available={profile.available} /> : null}
      </View>
      <Appearance />
      <Security />
      <Support />
    </Screen>
  )
}
