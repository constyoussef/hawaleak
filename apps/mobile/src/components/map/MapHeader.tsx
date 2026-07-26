import { View, TextInput, StyleSheet, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"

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
  return (
    <View style={styles.container}>
      {/* Right Side: Menu Drawer Button (RTL Start) */}
      <TouchableOpacity
        style={styles.iconButton}
        onPress={onMenuPress}
        activeOpacity={0.8}
      >
        <Ionicons name="menu-outline" size={22} color="#FFFFFF" />
      </TouchableOpacity>

      {/* Center: Search Input Bar */}
      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={20} color="#9CA3AF" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="ابحث عن مكان أو د..."
          placeholderTextColor="#9CA3AF"
          value={searchQuery}
          onChangeText={onSearchChange}
          textAlign="right"
        />
        <TouchableOpacity activeOpacity={0.7} style={styles.micButton}>
          <Ionicons name="mic-outline" size={20} color="#9CA3AF" />
        </TouchableOpacity>
      </View>

      {/* Left Side: Notification Bell Button (RTL End) */}
      <TouchableOpacity
        style={styles.iconButton}
        onPress={onNotificationPress}
        activeOpacity={0.8}
      >
        <Ionicons name="notifications-outline" size={22} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row-reverse",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
    zIndex: 30,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(26, 30, 48, 0.95)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  searchBar: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(22, 26, 42, 0.95)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    flexDirection: "row-reverse",
    alignItems: "center",
    paddingHorizontal: 14,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  searchIcon: {
    marginLeft: 4,
  },
  searchInput: {
    flex: 1,
    color: "#FFFFFF",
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
