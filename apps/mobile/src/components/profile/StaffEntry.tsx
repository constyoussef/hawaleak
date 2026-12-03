import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { isOwner, isStaff, useAuthStore } from '@/store/useAuthStore'
import { FONT, radius, useTheme, useThemedStyles, type Theme } from '@/theme'

/** Account tab entry to the staff field tool (not in the consumer navigation). */
export function StaffEntry() {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)

  if (!isStaff(user)) {
    if (isOwner(user)) return null
    return (
      <TouchableOpacity
        style={styles.link}
        onPress={() => router.push('/login')}
      >
        <Ionicons name="briefcase-outline" size={18} color={colors.ink2} />
        <Text style={styles.linkText}>دخول فريق العمل</Text>
      </TouchableOpacity>
    )
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>فريق العمل · {user!.email}</Text>
      <TouchableOpacity
        style={styles.primary}
        onPress={() => router.push('/staff/add')}
      >
        <Ionicons name="add-circle" size={22} color={colors.onBrand} />
        <Text style={styles.primaryText}>إضافة سريعة</Text>
      </TouchableOpacity>
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.secondary}
          onPress={() => router.push('/staff/recent')}
        >
          <Ionicons name="list" size={18} color={colors.ink} />
          <Text style={styles.secondaryText}>إضافاتي</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondary} onPress={() => signOut()}>
          <Ionicons name="log-out-outline" size={18} color={colors.ink} />
          <Text style={styles.secondaryText}>خروج</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    wrap: { width: '100%', gap: 8, marginTop: 16 },
    heading: {
      color: t.colors.ink2,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 13,
    },
    primary: {
      height: 54,
      borderRadius: radius.pill,
      backgroundColor: t.colors.brand,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    primaryText: {
      color: t.colors.onBrand,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 17,
    },
    row: { flexDirection: 'row', gap: 8 },
    secondary: {
      flex: 1,
      height: 48,
      borderRadius: radius.pill,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    secondaryText: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 15,
    },
    link: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 24,
      padding: 8,
    },
    linkText: {
      color: t.colors.ink2,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 14,
    },
  })
