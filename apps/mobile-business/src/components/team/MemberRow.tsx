import { Pressable, View } from 'react-native'
import type { BusinessBranch, BusinessMember } from '@hawaleak/types'
import { radius, space, useTheme } from '@/theme'
import { AppText, Surface } from '@/components/ui'
import { roleLabel } from '@/lib/roles'
import { memberBranchNames, TEAM_TEXT } from '@/lib/team'

/** One member: phone exactly as the API returns it (masked unless it is you), role, branches. */
export function MemberRow({
  member,
  branches,
  onPress,
}: {
  member: BusinessMember
  branches: readonly BusinessBranch[]
  /** Only for rows the caller may change. */
  onPress?: () => void
}) {
  const { colors } = useTheme()
  const body = (
    <Surface style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <AppText variant="headline" style={{ flex: 1, writingDirection: 'ltr', textAlign: 'right' }}>
          {member.phone}
        </AppText>
        {member.isMe ? (
          <View
            style={{
              backgroundColor: colors.brandSoft,
              borderRadius: radius.pill,
              paddingHorizontal: space.md,
              paddingVertical: space.xs,
            }}
          >
            <AppText variant="caption" tone="brand">
              {TEAM_TEXT.me}
            </AppText>
          </View>
        ) : null}
      </View>
      <AppText variant="bodySmall" tone="ink2">
        {roleLabel(member.role)}
      </AppText>
      {member.role !== 'OWNER' && member.role !== 'ADMIN' ? (
        <AppText variant="caption" tone="ink3">
          {memberBranchNames(member.placeIds, branches)}
        </AppText>
      ) : null}
    </Surface>
  )
  if (!onPress) return body
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${member.phone}، ${roleLabel(member.role)}`} onPress={onPress}>
      {body}
    </Pressable>
  )
}
