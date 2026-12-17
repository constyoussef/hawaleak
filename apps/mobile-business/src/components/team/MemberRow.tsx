import { Pressable, View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import type { BusinessBranch, BusinessMember } from '@hawaleak/types'
import { radius, space, useTheme } from '@/theme'
import { Ionicons } from '@expo/vector-icons'
import { AppText, Surface } from '@/components/ui'
import { roleLabel } from '@/lib/roles'
import { getTeam } from '@/i18n/team'
import { memberBranchNames } from '@/lib/team'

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
  const { locale } = useLocale()
  const t = getTeam(locale)
  const role = roleLabel(member.role, locale)
  const body = (
    <Surface style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: radius.pill,
            backgroundColor: member.role === 'OWNER' ? colors.brandSoft : colors.surface2,
            borderWidth: 1,
            borderColor: colors.panelBorder,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={member.role === 'OWNER' ? 'ribbon' : 'person'} size={22} color={colors.brandText} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="headline" style={{ writingDirection: 'ltr', alignSelf: 'flex-start' }}>
            {member.phone}
          </AppText>
          <AppText variant="bodySmall" tone="ink2">
            {role}
          </AppText>
        </View>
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
              {t.text.me}
            </AppText>
          </View>
        ) : null}
      </View>
      {member.role !== 'OWNER' && member.role !== 'ADMIN' ? (
        <AppText variant="caption" tone="ink3">
          {memberBranchNames(member.placeIds, branches, locale)}
        </AppText>
      ) : null}
    </Surface>
  )
  if (!onPress) return body
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${member.phone}${t.listSeparator}${role}`} onPress={onPress}>
      {body}
    </Pressable>
  )
}
