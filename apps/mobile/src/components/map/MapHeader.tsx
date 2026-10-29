import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { IconButton, SearchField } from '@/components/ui'
import { space, useTheme, useThemedStyles, type Theme } from '@/theme'

interface MapHeaderProps {
  searchQuery: string
  onSearchChange: (text: string) => void
  onMenuPress?: () => void
  onNotificationPress?: () => void
}

export const MapHeader: React.FC<MapHeaderProps> = ({
  searchQuery,
  onSearchChange,
  onMenuPress,
  onNotificationPress,
}) => {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  return (
    <View style={styles.container}>
      {/* Right Side: Menu Drawer Button (RTL Start) */}
      <IconButton
        icon="menu-outline"
        accessibilityLabel="القائمة"
        onPress={onMenuPress}
        style={styles.raised}
      />

      {/* Center: Search Input Bar */}
      <SearchField
        placeholder="ابحث عن مكان أو د..."
        value={searchQuery}
        onChangeText={onSearchChange}
        style={styles.search}
        trailing={
          <TouchableOpacity
            activeOpacity={0.7}
            accessibilityLabel="بحث صوتي"
            hitSlop={8}
          >
            <Ionicons name="mic-outline" size={20} color={colors.ink2} />
          </TouchableOpacity>
        }
      />

      {/* Left Side: Notification Bell Button (RTL End) */}
      <IconButton
        icon="notifications-outline"
        accessibilityLabel="الإشعارات"
        onPress={onNotificationPress}
        style={styles.raised}
      />
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: space.lg,
      paddingTop: space.md,
      paddingBottom: space.sm,
      gap: space.md - 2,
    },
    raised: t.elevation.raised,
    search: { flex: 1, minHeight: 46 },
  })
