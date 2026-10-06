import React from "react"
import { View, Text, StyleSheet, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { Glass } from "@/components/glass"
import { useTheme, useThemedStyles, type Theme } from "@/theme"

export const HeaderBar: React.FC = () => {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  return (
    <Glass level="regular" radius={24} style={styles.container}>
      <View style={styles.row}>
        {/* User Profile & Greeting (Right in RTL) */}
        <View style={styles.userSection}>
          {/* No mobile sign-in yet: a generic avatar instead of a made-up user. */}
          <View style={styles.avatar}>
            <Ionicons name="person" size={20} color={colors.brand} />
          </View>
          <View style={styles.userTextContainer}>
            <Text style={styles.userNameText}>مرحباً بك</Text>
          </View>
        </View>

        {/* Brand Logo (Center) */}
        <Text style={styles.logoText}>حواليك</Text>

        {/* Notification Icon (Left in RTL) — flat inside the glass bar (no glass-in-glass) */}
        <TouchableOpacity style={styles.iconBtn} activeOpacity={0.7}>
          <Ionicons name="notifications-outline" size={22} color={colors.brand} />
        </TouchableOpacity>
      </View>
    </Glass>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      marginHorizontal: 12,
      marginTop: 4,
    },
    row: {
      flexDirection: "row", // System RTL layout
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    userSection: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    avatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      borderWidth: 2,
      borderColor: t.colors.brand,
      backgroundColor: t.colors.brandSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    userTextContainer: {
      alignItems: "flex-end",
    },
    greetingText: {
      color: t.colors.ink2,
      fontSize: 11,
      fontWeight: "500",
    },
    userNameText: {
      color: t.colors.ink,
      fontSize: 15,
      fontWeight: "700",
    },
    logoText: {
      color: t.colors.brand,
      fontSize: 26,
      fontWeight: "900",
      letterSpacing: 1,
    },
    iconBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: t.colors.brandSoft,
      justifyContent: "center",
      alignItems: "center",
    },
  })
