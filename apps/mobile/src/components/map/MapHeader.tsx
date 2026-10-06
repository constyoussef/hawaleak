import { TextInput, StyleSheet, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { Glass, GlassGroup } from "@/components/glass"
import { useTheme, useThemedStyles, type Theme } from "@/theme"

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
    // Grouped so the three glass shapes merge and morph together on iOS 26.
    <GlassGroup spacing={10} style={styles.container}>
      {/* Right Side: Menu Drawer Button (RTL Start) */}
      <TouchableOpacity onPress={onMenuPress} activeOpacity={0.8}>
        <Glass level="regular" interactive radius={22} style={styles.iconButton}>
          <Ionicons name="menu-outline" size={22} color={colors.ink} />
        </Glass>
      </TouchableOpacity>

      {/* Center: Search Input Bar */}
      <Glass level="regular" radius={23} style={styles.searchBar}>
        <Ionicons name="search-outline" size={20} color={colors.ink2} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="ابحث عن مكان أو د..."
          placeholderTextColor={colors.ink3}
          value={searchQuery}
          onChangeText={onSearchChange}
          textAlign="right"
        />
        <TouchableOpacity activeOpacity={0.7} style={styles.micButton}>
          <Ionicons name="mic-outline" size={20} color={colors.ink2} />
        </TouchableOpacity>
      </Glass>

      {/* Left Side: Notification Bell Button (RTL End) */}
      <TouchableOpacity onPress={onNotificationPress} activeOpacity={0.8}>
        <Glass level="regular" interactive radius={22} style={styles.iconButton}>
          <Ionicons name="notifications-outline" size={22} color={colors.ink} />
        </Glass>
      </TouchableOpacity>
    </GlassGroup>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 8,
      gap: 10,
    },
    iconButton: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    searchBar: {
      flex: 1,
      height: 46,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
    },
    searchIcon: {
      marginStart: 4,
    },
    searchInput: {
      flex: 1,
      color: t.colors.ink,
      fontSize: 14,
      fontWeight: "500",
      paddingVertical: 0,
      paddingHorizontal: 8,
      fontFamily: "Cairo",
    },
    micButton: {
      padding: 4,
    },
  })
