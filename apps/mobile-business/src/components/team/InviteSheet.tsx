import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import type { BusinessBranch, InviteResponse } from '@hawaleak/types'
import { space } from '@/theme'
import { AppText, Banner, Button, Sheet, Surface } from '@/components/ui'
import { BranchChips } from '@/components/team/BranchChips'
import { RoleChips } from '@/components/team/RoleChips'
import {
  canLimitBranches,
  createInvite,
  inviteMessage,
  shareOnWhatsApp,
  shareText,
  teamErrorMessage,
  teamText,
  type AssignableRole,
} from '@/lib/team'

/** Invite: pick a role (and branches), get a one-time code, share it. The code is never kept after closing. */
export function InviteSheet({
  visible,
  businessId,
  businessName,
  branches,
  onClose,
}: {
  visible: boolean
  businessId: string
  businessName: string
  branches: readonly BusinessBranch[]
  onClose: () => void
}) {
  const { locale } = useLocale()
  const TEAM_TEXT = teamText(locale)
  const [role, setRole] = useState<AssignableRole>('EDITOR')
  const [placeIds, setPlaceIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [invite, setInvite] = useState<InviteResponse['data'] | null>(null)

  useEffect(() => {
    if (!visible) {
      setRole('EDITOR')
      setPlaceIds([])
      setError(null)
      setInvite(null)
    }
  }, [visible])

  const limited = canLimitBranches(role)
  const create = async () => {
    setBusy(true)
    setError(null)
    try {
      const input = limited && placeIds.length ? { role, placeIds } : { role }
      setInvite(await createInvite(businessId, input))
    } catch (e) {
      setError(teamErrorMessage(e, 'member', locale))
    } finally {
      setBusy(false)
    }
  }

  const text = invite
    ? inviteMessage({
        businessName,
        role: invite.role,
        code: invite.code,
        locale,
      })
    : ''
  const run = (fn: () => Promise<void>) => () =>
    void fn().catch(() => setError(TEAM_TEXT.unknown))

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={invite ? TEAM_TEXT.codeTitle : TEAM_TEXT.inviteTitle}
    >
      {invite ? (
        <View style={{ gap: space.md }}>
          <Surface style={{ alignItems: 'center' }}>
            <AppText
              variant="largeHeading"
              selectable
              style={{ writingDirection: 'ltr' }}
            >
              {invite.code}
            </AppText>
          </Surface>
          <Banner message={TEAM_TEXT.codeOnce} />
          <AppText variant="caption" tone="ink2">
            {TEAM_TEXT.codeExpiry}
          </AppText>
          {error ? <Banner variant="warning" message={error} /> : null}
          <Button
            label={TEAM_TEXT.share}
            onPress={run(() => shareText(text))}
          />
          <Button
            label={TEAM_TEXT.whatsapp}
            variant="secondary"
            onPress={run(() => shareOnWhatsApp(text))}
          />
          <Button
            label={TEAM_TEXT.done}
            variant="secondary"
            onPress={onClose}
          />
        </View>
      ) : (
        <View style={{ gap: space.md }}>
          <AppText variant="label" tone="ink2">
            {TEAM_TEXT.inviteRole}
          </AppText>
          <RoleChips value={role} onChange={setRole} />
          {limited && branches.length > 1 ? (
            <>
              <AppText variant="label" tone="ink2">
                {TEAM_TEXT.inviteBranches}
              </AppText>
              <BranchChips
                branches={branches}
                selected={placeIds}
                onChange={setPlaceIds}
              />
              <AppText variant="caption" tone="ink3">
                {TEAM_TEXT.inviteBranchesHint}
              </AppText>
            </>
          ) : null}
          {error ? <Banner variant="warning" message={error} /> : null}
          <Button
            label={TEAM_TEXT.inviteCreate}
            loading={busy}
            onPress={() => void create()}
          />
        </View>
      )}
    </Sheet>
  )
}
