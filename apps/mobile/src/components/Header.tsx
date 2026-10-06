import React from "react"
import { Text, StyleSheet, TouchableOpacity, View } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { Glass } from "@/components/glass"
import { useTheme, useThemedStyles, type Theme } from "@/theme"

export const Header: React.FC = () => {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  return (
    <View style={styles.container}>
      <TouchableOpacity activeOpacity={0.7}>
        <Glass level="thin" interactive radius={20} style={styles.iconBtn}>
          <Ionicons name="notifications-outline" size={22} color={colors.ink} />
        </Glass>
      </TouchableOpacity>

      <Text style={styles.logoText}>حواليك</Text>

      <TouchableOpacity activeOpacity={0.7}>
        <Glass level="thin" interactive radius={20} style={styles.iconBtn}>
          <Ionicons name="menu-outline" size={26} color={colors.ink} />
        </Glass>
      </TouchableOpacity>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingVertical: 14,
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
      justifyContent: "center",
      alignItems: "center",
    },
  })
