import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { AppText } from '@/components/ui'
import { isOwner, useAuthStore } from '@/store/useAuthStore'
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Account tab entry for place owners: sign in / claim a card, or open "مكاني". */
export function OwnerEntry() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)

  if (isOwner(user)) {
    return (
      <View style={styles.wrap}>
        <AppText variant="label" color="ink2">
          صاحب مكان · {user!.phone}
        </AppText>
        <TouchableOpacity style={styles.primary} onPress={() => router.push('/owner')} activeOpacity={0.85}>
          <Ionicons name="storefront" size={22} color={colors.onBrand} />
          <AppText variant="headline" color="onBrand">
            مكاني
          </AppText>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondary}
          onPress={async () => {
            await signOut()
            qc.removeQueries({ queryKey: ['owner'] })
          }}
        >
          <Ionicons name="log-out-outline" size={18} color={colors.ink} />
          <AppText variant="label">خروج</AppText>
        </TouchableOpacity>
      </View>
    )
  }

  // Staff sessions have their own entry; no second role at once.
  if (user) return null

  return (
    <TouchableOpacity style={styles.secondary} onPress={() => router.push('/owner/start')} activeOpacity={0.85}>
      <Ionicons name="storefront-outline" size={20} color={colors.ink} />
      <AppText variant="label">أنا صاحب مكان</AppText>
    </TouchableOpacity>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { width: '100%', gap: space.sm },
    primary: {
      height: 54,
      borderRadius: radius.pill,
      backgroundColor: t.colors.brand,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
    },
    secondary: {
      alignSelf: 'stretch',
      height: 50,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: space.sm,
    },
  })
