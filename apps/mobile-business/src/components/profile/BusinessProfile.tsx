import { useState } from 'react'
import { View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import type { MyBusiness } from '@hawaleak/types'
import { useBusinessAccount } from '@/i18n/businessAccount'
import { space } from '@/theme'
import {
  AppText,
  Banner,
  Button,
  ConfirmSheet,
  Sheet,
  TextField,
} from '@/components/ui'
import { AccountGroup } from '@/components/account/AccountGroup'
import { AccountRow } from '@/components/account/AccountRow'
import { loadBusinesses } from '@/lib/businessData'
import {
  afterBusinessGone,
  buildProfileUpdate,
  isHiddenByOwner,
  nameProblem,
  profileText,
} from '@/lib/profile'
import {
  canEditProfile,
  canOwnBusiness,
  isStale,
  nameOf,
  removeMember,
  runBusinessAction,
  teamErrorMessage,
  updateBusiness,
} from '@/lib/team'

type Pending = 'hide' | 'unhide' | 'archive' | 'leave' | null

/** The business actions on the Account tab: edit, hide, archive (Owner), leave. Each risky step asks first. */
export function BusinessProfile({ current }: { current: MyBusiness }) {
  const b = current.business
  const { locale } = useLocale()
  const PROFILE_TEXT = profileText(locale)
  const ACCOUNT_TEXT = useBusinessAccount().text
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(b.name)
  const [nameAr, setNameAr] = useState(b.nameAr ?? '')
  const [pending, setPending] = useState<Pending>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const canEdit = canEditProfile(current.role) && b.status !== 'ARCHIVED'
  const owner = canOwnBusiness(current.role) && b.status !== 'ARCHIVED'
  const hiddenByOwner = isHiddenByOwner(current)
  const hiddenByPlatform = !!b.hiddenAt && !hiddenByOwner

  const openEdit = () => {
    setName(b.name)
    setNameAr(b.nameAr ?? '')
    setError(null)
    setDone(null)
    setEditing(true)
  }
  const ask = (p: Pending) => {
    setError(null)
    setDone(null)
    setPending(p)
  }

  const fail = (e: unknown, ctx: 'member' | 'business') => {
    setError(teamErrorMessage(e, ctx, locale))
    // A stale version or a business that is gone: show what is current.
    if (isStale(e)) void loadBusinesses()
  }

  const save = async () => {
    const patch = buildProfileUpdate(b, { name, nameAr })
    if (Object.keys(patch).length === 0) {
      setEditing(false)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await updateBusiness(b.id, patch)
      await loadBusinesses()
      setEditing(false)
      setDone(PROFILE_TEXT.saved)
    } catch (e) {
      fail(e, 'business')
    } finally {
      setBusy(false)
    }
  }

  const confirm = async () => {
    if (!pending) return
    setBusy(true)
    setError(null)
    try {
      if (pending === 'leave') {
        await removeMember(b.id, current.membershipId)
        setPending(null)
        await afterBusinessGone(b.id)
      } else {
        await runBusinessAction(b.id, pending, b.businessVersion)
        setPending(null)
        if (pending === 'archive') await afterBusinessGone(b.id)
        else await loadBusinesses()
      }
    } catch (e) {
      fail(e, pending === 'leave' ? 'member' : 'business')
    } finally {
      setBusy(false)
    }
  }

  const sheet = {
    hide: {
      title: PROFILE_TEXT.hideTitle,
      message: PROFILE_TEXT.hideMessage,
      label: PROFILE_TEXT.hide,
    },
    unhide: {
      title: PROFILE_TEXT.unhideTitle,
      message: PROFILE_TEXT.unhideMessage,
      label: PROFILE_TEXT.unhide,
    },
    archive: {
      title: PROFILE_TEXT.archiveTitle,
      message: PROFILE_TEXT.archiveMessage,
      label: PROFILE_TEXT.archiveConfirm,
    },
    leave: {
      title: PROFILE_TEXT.leaveTitle,
      message: PROFILE_TEXT.leaveMessage,
      label: PROFILE_TEXT.leaveConfirm,
    },
  } as const
  const active = pending ? sheet[pending] : null

  return (
    <>
      {b.status === 'ARCHIVED' ? (
        <Banner message={PROFILE_TEXT.archived} />
      ) : null}
      {hiddenByOwner ? (
        <Banner variant="warning" message={PROFILE_TEXT.hidden} />
      ) : null}
      {hiddenByPlatform ? (
        <Banner variant="warning" message={PROFILE_TEXT.hiddenByPlatform} />
      ) : null}
      {done ? <Banner variant="success" message={done} /> : null}
      {error && !editing && !pending ? (
        <Banner variant="warning" message={error} />
      ) : null}
      <AccountGroup title={ACCOUNT_TEXT.manage}>
        {canEdit ? (
          <AccountRow
            icon="create-outline"
            title={PROFILE_TEXT.edit}
            chevron
            onPress={openEdit}
          />
        ) : null}
        {owner && !hiddenByPlatform ? (
          <AccountRow
            icon={hiddenByOwner ? 'eye-outline' : 'eye-off-outline'}
            title={hiddenByOwner ? PROFILE_TEXT.unhide : PROFILE_TEXT.hide}
            chevron
            onPress={() => ask(hiddenByOwner ? 'unhide' : 'hide')}
          />
        ) : null}
        {owner ? (
          <AccountRow
            icon="archive-outline"
            title={PROFILE_TEXT.archive}
            destructive
            onPress={() => ask('archive')}
          />
        ) : null}
        <AccountRow
          icon="exit-outline"
          title={PROFILE_TEXT.leave}
          destructive
          onPress={() => ask('leave')}
        />
      </AccountGroup>

      <Sheet
        visible={editing}
        onClose={() => setEditing(false)}
        title={PROFILE_TEXT.edit}
      >
        <View style={{ gap: space.md }}>
          <TextField
            label={PROFILE_TEXT.name}
            value={name}
            onChangeText={setName}
            editable={!busy}
            maxLength={120}
          />
          <TextField
            label={PROFILE_TEXT.nameAr}
            value={nameAr}
            onChangeText={setNameAr}
            editable={!busy}
            maxLength={120}
          />
          {nameProblem(name, locale) ? (
            <AppText variant="caption" tone="danger">
              {nameProblem(name, locale)}
            </AppText>
          ) : null}
          {error ? <Banner variant="warning" message={error} /> : null}
          <Button
            label={PROFILE_TEXT.save}
            disabled={!!nameProblem(name, locale)}
            loading={busy}
            onPress={() => void save()}
          />
        </View>
      </Sheet>

      <ConfirmSheet
        visible={!!pending}
        title={active?.title ?? ''}
        message={active?.message ?? ''}
        confirmLabel={active?.label ?? PROFILE_TEXT.confirm}
        destructive={pending === 'archive' || pending === 'leave'}
        typeToConfirm={pending === 'archive' ? nameOf(b) : undefined}
        busy={busy}
        error={pending ? error : null}
        onConfirm={() => void confirm()}
        onCancel={() => setPending(null)}
      />
    </>
  )
}
