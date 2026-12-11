import { I18nManager, Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { AppText, ListRow, ListSection, Surface } from '@/components/ui'
import { useOnlineClaims } from '@/hooks/useClaims'
import { canClaim, isOwner, isStaff, useAuthStore } from '@/store/useAuthStore'
import { ProfileGroup } from './ProfileGroup'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** The owner call to action: a surface card with a warmSoft icon disc. */
function OwnerCard({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: 'storefront' | 'storefront-outline'
  title: string
  subtitle?: string
  onPress: () => void
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}، ${subtitle}` : title}
      onPress={onPress}
    >
      <Surface variant="card" radius={radius.lg} style={styles.card}>
        <View style={styles.disc}>
          <Ionicons name={icon} size={22} color={colors.ink} />
        </View>
        <View style={styles.texts}>
          <AppText variant="headline">{title}</AppText>
          {subtitle ? (
            <AppText variant="caption" color="ink2">
              {subtitle}
            </AppText>
          ) : null}
        </View>
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
          size={20}
          color={colors.ink2}
        />
      </Surface>
    </Pressable>
  )
}

/** Where "Add my business" sends someone who is not signed in: sign up first, then the form. */
export const ADD_BUSINESS_VIA_ACCOUNT = {
  pathname: '/owner/account',
  params: { next: '/owner/add-business' },
} as const

/**
 * Account tab entry for place owners: sign in / claim a card, open "مكاني",
 * and (when online claims are on) "طلباتي" and "ضيف نشاطي". A USER who
 * signed up to claim a place has the same requests entries.
 */
export function OwnerEntry() {
  const router = useRouter()
  const styles = useThemedStyles(makeStyles)
  const user = useAuthStore((s) => s.user)
  const onlineClaims = useOnlineClaims()

  if (canClaim(user)) {
    return (
      <View style={styles.group}>
        {isOwner(user) ? (
          <OwnerCard
            icon="storefront"
            title="مكاني"
            subtitle={user!.phone ?? undefined}
            onPress={() => router.push('/owner')}
          />
        ) : null}
        <ProfileGroup
          icon="storefront-outline"
          title={isOwner(user) ? 'صاحب مكان' : 'طلبات الملكية'}
        >
          <ListSection>
            {onlineClaims ? (
              <>
                <ListRow
                  icon="document-text-outline"
                  title="طلباتي"
                  chevron
                  onPress={() => router.push('/owner/requests')}
                />
                <ListRow
                  icon="add-circle-outline"
                  title="ضيف نشاطي"
                  chevron
                  onPress={() => router.push('/owner/add-business')}
                />
              </>
            ) : null}
          </ListSection>
        </ProfileGroup>
      </View>
    )
  }

  // Staff sessions have their own entry; no second role at once.
  if (isStaff(user)) return null

  return (
    <View style={styles.group}>
      <OwnerCard
        icon="storefront-outline"
        title="أنا صاحب مكان"
        onPress={() => router.push('/owner/start')}
      />
      {onlineClaims ? (
        <ListSection>
          <ListRow
            icon="add-circle-outline"
            title="ضيف نشاطي"
            chevron
            onPress={() => router.push(ADD_BUSINESS_VIA_ACCOUNT)}
          />
        </ListSection>
      ) : null}
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    group: { gap: space.lg },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 64,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
    },
    disc: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.warmSoft,
    },
    texts: { flex: 1 },
  })
