import { useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { AppText } from '@/components/ui'
import { useAreas } from '@/hooks/useArea'
import { useMyClaims, useOnlineClaims } from '@/hooks/useClaims'
import { useAccountStrings } from '@/i18n/account'
import { ltr } from '@/lib/buildInfo'
import { isOpenClaim } from '@/lib/ownerClaims'
import { useAreaStore } from '@/store/useAreaStore'
import { canClaim, useAuthStore } from '@/store/useAuthStore'
import { useSavedStore } from '@/store/useSavedStore'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

interface Tile {
  key: string
  icon: keyof typeof Ionicons.glyphMap
  value: string
  label: string
  onPress: () => void
}

/**
 * Quick tiles under the header: saved count, my open requests (claimants and
 * owners, online claims on) and the chosen area. A tile without real data is
 * not shown, and none at all means no row.
 */
export function ProfileTiles() {
  const account = useAccountStrings()
  const router = useRouter()
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const user = useAuthStore((st) => st.user)
  const saved = useSavedStore((st) => st.saved)
  const savedCount = useMemo(() => Object.keys(saved).length, [saved])
  const onlineClaims = useOnlineClaims()
  const claims = useMyClaims()
  const slug = useAreaStore((st) => st.slug)
  const areas = useAreas()
  const area = slug ? areas.data?.find((a) => a.slug === slug) : undefined

  const tiles: Tile[] = []
  if (savedCount > 0) {
    tiles.push({
      key: 'saved',
      icon: 'bookmark-outline',
      value: ltr(String(savedCount)),
      label: account.tiles.saved,
      onPress: () => router.push('/saved'),
    })
  }
  if (canClaim(user) && onlineClaims && claims.data) {
    tiles.push({
      key: 'requests',
      icon: 'document-text-outline',
      value: ltr(String(claims.data.filter((c) => isOpenClaim(c.status)).length)),
      label: account.work.myRequests,
      onPress: () => router.push('/owner/requests'),
    })
  }
  if (area) {
    tiles.push({
      key: 'area',
      icon: 'map-outline',
      value: area.nameAr,
      label: account.privacy.area,
      onPress: () => router.push('/areas'),
    })
  }
  if (tiles.length === 0) return null

  return (
    <View style={styles.row}>
      {tiles.map((t) => (
        <Pressable
          key={t.key}
          accessibilityRole="button"
          accessibilityLabel={`${t.label}: ${t.value}`}
          onPress={t.onPress}
          style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
        >
          <Ionicons name={t.icon} size={20} color={colors.brandText} />
          <AppText variant="headline" numberOfLines={1}>
            {t.value}
          </AppText>
          <AppText variant="caption" color="ink2" numberOfLines={1}>
            {t.label}
          </AppText>
        </Pressable>
      ))}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: space.sm },
    tile: {
      flex: 1,
      minHeight: 44,
      gap: space.xs,
      padding: space.md,
      alignItems: 'flex-start',
      borderRadius: radius.lg,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.separator,
    },
    pressed: { backgroundColor: t.colors.surface2 },
  })
