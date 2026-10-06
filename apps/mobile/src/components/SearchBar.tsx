import React from "react"
import { TextInput, StyleSheet, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { Glass } from "@/components/glass"
import { useTheme, useThemedStyles, type Theme } from "@/theme"

export const SearchBar: React.FC = () => {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)

  return (
    <Glass level="thin" interactive radius={16} style={styles.container}>
      <Ionicons name="search" size={20} color={colors.brand} style={styles.searchIcon} />
      <TextInput
        style={styles.input}
        placeholder="البحث عن أماكن، مطاعم..."
        placeholderTextColor={colors.ink3}
        textAlign="right"
      />
      <TouchableOpacity activeOpacity={0.7} style={styles.filterBtn}>
        <Ionicons name="options-outline" size={20} color={colors.ink2} />
      </TouchableOpacity>
    </Glass>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    container: {
      flexDirection: "row", // System RTL layout
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginHorizontal: 16,
      marginVertical: 12,
    },
    searchIcon: {
      marginStart: 8,
    },
    input: {
      flex: 1,
      color: t.colors.ink,
      fontSize: 15,
      paddingVertical: 2,
    },
    filterBtn: {
      padding: 4,
    },
  })
