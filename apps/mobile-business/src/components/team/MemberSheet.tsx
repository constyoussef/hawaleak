import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import type { BusinessBranch, BusinessMember } from '@hawaleak/types'
import { space } from '@/theme'
import { AppText, Banner, Button, ConfirmSheet, Sheet } from '@/components/ui'
import { BranchChips } from '@/components/team/BranchChips'
import { RoleChips } from '@/components/team/RoleChips'
import {
  canLimitBranches,
  isStale,
  removeMember,
  removeMessage,
  teamErrorMessage,
  teamText,
  updateMember,
  type AssignableRole,
} from '@/lib/team'

/** Change a member's role and branches, or remove them; both ask first (remove) or send the version (change). */
export function MemberSheet({
  member,
  businessId,
  branches,
  onClose,
  onChanged,
  onStale,
}: {
  member: BusinessMember | null
  businessId: string
  branches: readonly BusinessBranch[]
  onClose: () => void
  /** The new member list, after a change. */
  onChanged: (items: BusinessMember[] | null) => void
  /** The list on screen is out of date: the caller refetches and shows the message. */
  onStale: () => void
}) {
  const { locale } = useLocale()
  const TEAM_TEXT = teamText(locale)
  const [role, setRole] = useState<AssignableRole>('EDITOR')
  const [placeIds, setPlaceIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    if (member) {
      setRole(member.role === 'OWNER' ? 'ADMIN' : member.role)
      setPlaceIds(member.placeIds)
      setError(null)
      setConfirming(false)
    }
  }, [member])

  if (!member) return null
  const limited = canLimitBranches(role)
  const changed =
    role !== member.role ||
    (limited && [...placeIds].sort().join() !== [...member.placeIds].sort().join())

  const fail = (e: unknown) => {
    if (isStale(e)) {
      onStale()
      onClose()
    } else setError(teamErrorMessage(e, 'member', locale))
  }

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      onChanged(
        await updateMember(businessId, member.id, {
          version: member.version,
          role,
          ...(limited ? { placeIds } : {}),
        }),
      )
      onClose()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    setError(null)
    try {
      await removeMember(businessId, member.id)
      setConfirming(false)
      onChanged(null)
      onClose()
    } catch (e) {
      setConfirming(false)
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Sheet visible={!confirming} onClose={onClose} title={TEAM_TEXT.editMember}>
        <View style={{ gap: space.md }}>
          <AppText variant="headline" style={{ writingDirection: 'ltr', alignSelf: 'flex-start' }}>
            {member.phone}
          </AppText>
          <AppText variant="label" tone="ink2">
            {TEAM_TEXT.inviteRole}
          </AppText>
          <RoleChips value={role} onChange={setRole} />
          {limited && branches.length > 1 ? (
            <>
              <AppText variant="label" tone="ink2">
                {TEAM_TEXT.inviteBranches}
              </AppText>
              <BranchChips branches={branches} selected={placeIds} onChange={setPlaceIds} />
            </>
          ) : null}
          {error ? <Banner variant="warning" message={error} /> : null}
          <Button label={TEAM_TEXT.save} disabled={!changed} loading={busy} onPress={() => void save()} />
          <Button label={TEAM_TEXT.remove} variant="danger" disabled={busy} onPress={() => setConfirming(true)} />
        </View>
      </Sheet>
      <ConfirmSheet
        visible={confirming}
        title={TEAM_TEXT.removeTitle}
        message={removeMessage(member.phone, locale)}
        confirmLabel={TEAM_TEXT.removeConfirm}
        destructive
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}
