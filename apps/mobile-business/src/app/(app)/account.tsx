import { useState } from 'react'
import { Linking, ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useLocale, type LocaleCode } from '@hawaleak/i18n'
import { space, useTheme } from '@/theme'
import { AppText, Banner, ConfirmSheet, SegmentedControl } from '@/components/ui'
import { AccountGroup } from '@/components/account/AccountGroup'
import { AccountRow } from '@/components/account/AccountRow'
import { ProfileHeader } from '@/components/account/ProfileHeader'
import { SwitchBusinessSheet } from '@/components/account/SwitchBusinessSheet'
import { BusinessProfile } from '@/components/profile/BusinessProfile'
import { useAccountSecurity } from '@/i18n/accountSecurity'
import { useBusinessCore } from '@/i18n/businessCore'
import { applyLanguage } from '@/i18n/direction'
import {
  ABOUT_URL,
  ACCOUNT_TEXT,
  PRIVACY_URL,
  businessState,
  categoryLabel,
  supportWhatsappUrl,
} from '@/lib/account'
import { currentVersionLabel } from '@/lib/appVersion'
import { logout, logoutAll, session } from '@/lib/auth'
import { canManageMembers, nameOf } from '@/lib/team'
import { useTabBarClearance } from '@/lib/useTabBarClearance'
import { selectCurrent, useBusinessStore } from '@/store/useBusinessStore'
import { useThemeStore, type ThemePreference } from '@/store/useThemeStore'

const APPEARANCE: readonly { value: ThemePreference; label: string }[] = [
  { value: 'system', label: ACCOUNT_TEXT.appearanceSystem },
  { value: 'light', label: ACCOUNT_TEXT.appearanceLight },
  { value: 'dark', label: ACCOUNT_TEXT.appearanceDark },
]

type Confirm = 'signOut' | 'logoutAll' | null

/**
 * حسابي: who is signed in and their role, the current business, appearance,
 * security, help and about, then sign out. Only what the app and API really do.
 */
export default function Account() {
  const clearance = useTabBarClearance()
  const { colors } = useTheme()
  const { locale } = useLocale()
  const core = useBusinessCore()
  const sec = useAccountSecurity()
  const router = useRouter()
  const preference = useThemeStore((s) => s.preference)
  const setPreference = useThemeStore((s) => s.setPreference)
  const [restartNeeded, setRestartNeeded] = useState(false)
  const items = useBusinessStore((s) => s.items)
  const currentId = useBusinessStore((s) => s.currentId)
  const current = selectCurrent({ items, currentId })
  const [switching, setSwitching] = useState(false)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const state = session.getState()
  const phone = state.status === 'signedIn' ? state.session.user.phone : null

  const open = (url: string, failure: string) => {
    setNotice(null)
    Linking.openURL(url).catch(() => setNotice(failure))
  }
  const ask = (c: Confirm) => {
    setError(null)
    setConfirm(c)
  }
  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      if (confirm === 'logoutAll') await logoutAll()
      else await logout()
      setConfirm(null)
    } catch {
      setError(ACCOUNT_TEXT.logoutAllFailed)
    } finally {
      setBusy(false)
    }
  }

  const onSelectLanguage = async (code: LocaleCode) => {
    const res = await applyLanguage(code)
    if (res.needsReload && !res.reloaded) setRestartNeeded(true)
  }

  const languageOptions: readonly { value: LocaleCode; label: string }[] = [
    { value: 'ar', label: core.languageSection.ar },
    { value: 'en', label: core.languageSection.en },
  ]

  const biz = current?.business
  const bState = current ? businessState(current) : null
  const category = biz ? categoryLabel(biz.categorySlug) : null
  const stateTone = bState?.tone === 'good' ? 'live' : bState?.tone === 'warn' ? 'danger' : 'ink3'
  const confirmCopy =
    confirm === 'logoutAll'
      ? { title: ACCOUNT_TEXT.logoutAllTitle, message: ACCOUNT_TEXT.logoutAllMessage, label: ACCOUNT_TEXT.logoutAllConfirm }
      : { title: ACCOUNT_TEXT.signOutTitle, message: ACCOUNT_TEXT.signOutMessage, label: ACCOUNT_TEXT.signOut }

  return (
    <ScrollView
      contentContainerStyle={{ paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: clearance, gap: space.xl }}
      showsVerticalScrollIndicator={false}
    >
      <ProfileHeader phone={phone} current={current} />

      {current && biz && bState ? (
        <>
          <AccountGroup title={ACCOUNT_TEXT.business}>
            <AccountRow icon="storefront-outline" title={ACCOUNT_TEXT.businessName} value={nameOf(biz)} />
            {category ? <AccountRow icon="pricetag-outline" title={ACCOUNT_TEXT.category} value={category} /> : null}
            <AccountRow
              icon="location-outline"
              title={ACCOUNT_TEXT.branches}
              value={String(biz.branches.length)}
              chevron
              onPress={() => router.push('/branches')}
            />
            <AccountRow
              icon="shield-checkmark-outline"
              title={ACCOUNT_TEXT.status}
              value={bState.label}
              valueTone={stateTone}
            />
            {items.length > 1 ? (
              <AccountRow icon="swap-horizontal-outline" title={ACCOUNT_TEXT.switchBusiness} chevron onPress={() => setSwitching(true)} />
            ) : null}
            {canManageMembers(current.role) ? (
              <AccountRow icon="people-outline" title={ACCOUNT_TEXT.team} chevron onPress={() => router.push('/team')} />
            ) : null}
          </AccountGroup>

          {bState.detail ? <Banner variant={bState.tone === 'warn' ? 'warning' : 'info'} message={bState.detail} /> : null}

          <BusinessProfile current={current} />
        </>
      ) : null}

      <AccountGroup title={ACCOUNT_TEXT.preferences}>
        <View style={{ padding: space.lg, gap: space.md }}>
          <AppText variant="body">{ACCOUNT_TEXT.appearance}</AppText>
          <SegmentedControl options={APPEARANCE} value={preference} onChange={setPreference} />
          <AppText variant="body">{core.languageSection.title}</AppText>
          <SegmentedControl options={languageOptions} value={locale} onChange={(v) => void onSelectLanguage(v)} />
          {restartNeeded ? <Banner variant="info" message={core.languageSection.restartHint} /> : null}
        </View>
      </AccountGroup>

      <AccountGroup title={ACCOUNT_TEXT.security}>
        <AccountRow
          icon="key-outline"
          title={sec.rows.changePassword}
          chevron
          onPress={() => router.push('/change-password')}
        />
        <AccountRow icon="phone-portrait-outline" title={ACCOUNT_TEXT.logoutAll} chevron onPress={() => ask('logoutAll')} />
        <AccountRow
          icon="trash-outline"
          title={sec.rows.deleteAccount}
          destructive
          chevron
          onPress={() => router.push('/delete-account')}
        />
      </AccountGroup>

      <AccountGroup title={ACCOUNT_TEXT.help}>
        <AccountRow
          icon="logo-whatsapp"
          title={ACCOUNT_TEXT.whatsapp}
          external
          onPress={() => open(supportWhatsappUrl(), ACCOUNT_TEXT.whatsappFailed)}
        />
      </AccountGroup>

      <AccountGroup title={ACCOUNT_TEXT.about}>
        <AccountRow
          icon="lock-closed-outline"
          title={ACCOUNT_TEXT.privacy}
          external
          onPress={() => open(PRIVACY_URL, ACCOUNT_TEXT.openLinkFailed)}
        />
        <AccountRow
          icon="information-circle-outline"
          title={ACCOUNT_TEXT.aboutPage}
          external
          onPress={() => open(ABOUT_URL, ACCOUNT_TEXT.openLinkFailed)}
        />
      </AccountGroup>

      {notice ? <Banner variant="warning" message={notice} /> : null}

      <AccountGroup>
        <AccountRow icon="log-out-outline" title={ACCOUNT_TEXT.signOut} destructive onPress={() => ask('signOut')} />
      </AccountGroup>

      <AppText variant="caption" style={{ color: colors.ink3 }} center>
        {currentVersionLabel(locale)}
      </AppText>

      <SwitchBusinessSheet visible={switching} onClose={() => setSwitching(false)} />
      <ConfirmSheet
        visible={confirm !== null}
        title={confirmCopy.title}
        message={confirmCopy.message}
        confirmLabel={confirmCopy.label}
        cancelLabel={ACCOUNT_TEXT.cancel}
        destructive
        busy={busy}
        error={error}
        onConfirm={() => void run()}
        onCancel={() => setConfirm(null)}
      />
    </ScrollView>
  )
}
