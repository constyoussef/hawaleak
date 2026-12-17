import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshControl, ScrollView, View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import type { BusinessMember } from '@hawaleak/types'
import { useBusinessCore } from '@/i18n/businessCore'
import { useTabBarClearance } from '@/lib/useTabBarClearance'
import { space } from '@/theme'
import { ScreenHeader } from '@/components/layout/ScreenHeader'
import { AppText, Banner, Button, EmptyState } from '@/components/ui'
import { InviteSheet } from '@/components/team/InviteSheet'
import { MemberRow } from '@/components/team/MemberRow'
import { MemberSheet } from '@/components/team/MemberSheet'
import { canManageMembers, fetchMembers, nameOf, teamErrorMessage, teamText } from '@/lib/team'
import { selectCurrent, useBusinessStore } from '@/store/useBusinessStore'

/** The members of the current business, and the invite flow (Owner and Admin). */
export default function Team() {
  const clearance = useTabBarClearance()
  const { locale } = useLocale()
  const core = useBusinessCore()
  const TEAM_TEXT = teamText(locale)
  const items = useBusinessStore((s) => s.items)
  const currentId = useBusinessStore((s) => s.currentId)
  const current = selectCurrent({ items, currentId })
  const businessId = current?.business.id ?? null
  const manage = current ? canManageMembers(current.role) : false

  const [members, setMembers] = useState<BusinessMember[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [editing, setEditing] = useState<BusinessMember | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const load = useCallback(async () => {
    if (!businessId) return
    try {
      const list = await fetchMembers(businessId)
      if (!alive.current) return
      setMembers(list)
      setError(null)
    } catch (e) {
      if (alive.current) setError(teamErrorMessage(e, 'member', locale))
    }
  }, [businessId, locale])

  useEffect(() => {
    setMembers(null)
    setNotice(null)
    if (businessId && manage) void load()
  }, [businessId, manage, load])

  if (!current) {
    return (
      <AppText variant="body" tone="ink2" center style={{ padding: space.xxl }}>
        {core.loading}
      </AppText>
    )
  }
  if (!manage) {
    return <EmptyState icon="people-outline" title={TEAM_TEXT.title} description={TEAM_TEXT.viewerOnly} />
  }
  if (error && members === null) {
    return (
      <EmptyState icon="cloud-offline-outline" title={TEAM_TEXT.loadError} description={error}>
        <Button label={TEAM_TEXT.retry} onPress={() => void load()} />
      </EmptyState>
    )
  }

  const branches = current.business.branches
  const refresh = async () => {
    setRefreshing(true)
    setNotice(null)
    await load()
    if (alive.current) setRefreshing(false)
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={{ paddingBottom: clearance, gap: space.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <ScreenHeader title={TEAM_TEXT.title} subtitle={nameOf(current.business)} icon="people" />
        <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
        {notice ? <Banner variant="warning" message={notice} /> : null}
        <Button label={TEAM_TEXT.invite} onPress={() => setInviting(true)} />
        {members === null ? (
          <AppText variant="body" tone="ink2">
            {core.loading}
          </AppText>
        ) : members.length === 0 ? (
          <AppText variant="body" tone="ink2">
            {TEAM_TEXT.empty}
          </AppText>
        ) : (
          members.map((m) => (
            <MemberRow
              key={m.id}
              member={m}
              branches={branches}
              onPress={m.isMe || m.role === 'OWNER' ? undefined : () => setEditing(m)}
            />
          ))
        )}
        {notice ? <Button label={TEAM_TEXT.refresh} variant="secondary" onPress={() => void refresh()} /> : null}
        </View>
      </ScrollView>
      <InviteSheet
        visible={inviting}
        businessId={current.business.id}
        businessName={nameOf(current.business)}
        branches={branches}
        onClose={() => setInviting(false)}
      />
      <MemberSheet
        member={editing}
        businessId={current.business.id}
        branches={branches}
        onClose={() => setEditing(null)}
        onChanged={(list) => (list ? setMembers(list) : void load())}
        onStale={() => {
          setNotice(TEAM_TEXT.stale)
          void load()
        }}
      />
    </>
  )
}
