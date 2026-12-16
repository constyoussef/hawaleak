import { useState } from 'react'
import { View } from 'react-native'
import type { MyBusiness } from '@hawaleak/types'
import { space } from '@/theme'
import { AppText, Banner, Button, ConfirmSheet, Sheet, Surface, TextField } from '@/components/ui'
import { loadBusinesses } from '@/lib/businessData'
import { roleLabel } from '@/lib/roles'
import { PROFILE_TEXT, afterBusinessGone, buildProfileUpdate, isHiddenByOwner, nameProblem } from '@/lib/profile'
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

/** The business profile on the Account tab: edit, hide, archive (Owner), leave. Each risky step asks first. */
export function BusinessProfile({ current }: { current: MyBusiness }) {
  const b = current.business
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
    setError(teamErrorMessage(e, ctx))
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
    hide: { title: PROFILE_TEXT.hideTitle, message: PROFILE_TEXT.hideMessage, label: PROFILE_TEXT.hide },
    unhide: { title: PROFILE_TEXT.unhideTitle, message: PROFILE_TEXT.unhideMessage, label: PROFILE_TEXT.unhide },
    archive: { title: PROFILE_TEXT.archiveTitle, message: PROFILE_TEXT.archiveMessage, label: PROFILE_TEXT.archiveConfirm },
    leave: { title: PROFILE_TEXT.leaveTitle, message: PROFILE_TEXT.leaveMessage, label: PROFILE_TEXT.leaveConfirm },
  } as const
  const active = pending ? sheet[pending] : null

  return (
    <>
      <Surface style={{ gap: space.md }}>
        <AppText variant="sectionHeading">{PROFILE_TEXT.title}</AppText>
        <View style={{ gap: space.xs }}>
          <AppText variant="body">{nameOf(b)}</AppText>
          <AppText variant="caption" tone="ink2">
            {roleLabel(current.role)}
          </AppText>
        </View>
        {b.status === 'ARCHIVED' ? <Banner message={PROFILE_TEXT.archived} /> : null}
        {hiddenByOwner ? <Banner variant="warning" message={PROFILE_TEXT.hidden} /> : null}
        {hiddenByPlatform ? <Banner variant="warning" message={PROFILE_TEXT.hiddenByPlatform} /> : null}
        {done ? <Banner variant="success" message={done} /> : null}
        {error && !editing && !pending ? <Banner variant="warning" message={error} /> : null}
        {canEdit ? <Button label={PROFILE_TEXT.edit} variant="secondary" onPress={openEdit} /> : null}
        {owner && !hiddenByPlatform ? (
          <Button
            label={hiddenByOwner ? PROFILE_TEXT.unhide : PROFILE_TEXT.hide}
            variant="secondary"
            onPress={() => ask(hiddenByOwner ? 'unhide' : 'hide')}
          />
        ) : null}
        {owner ? <Button label={PROFILE_TEXT.archive} variant="danger" onPress={() => ask('archive')} /> : null}
        <Button label={PROFILE_TEXT.leave} variant="danger" onPress={() => ask('leave')} />
      </Surface>

      <Sheet visible={editing} onClose={() => setEditing(false)} title={PROFILE_TEXT.edit}>
        <View style={{ gap: space.md }}>
          <TextField label={PROFILE_TEXT.name} value={name} onChangeText={setName} editable={!busy} maxLength={120} />
          <TextField label={PROFILE_TEXT.nameAr} value={nameAr} onChangeText={setNameAr} editable={!busy} maxLength={120} />
          {nameProblem(name) ? (
            <AppText variant="caption" tone="danger">
              {nameProblem(name)}
            </AppText>
          ) : null}
          {error ? <Banner variant="warning" message={error} /> : null}
          <Button label={PROFILE_TEXT.save} disabled={!!nameProblem(name)} loading={busy} onPress={() => void save()} />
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
