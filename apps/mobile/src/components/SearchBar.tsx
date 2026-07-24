import React from "react"
import { View, TextInput, StyleSheet, TouchableOpacity } from "react-native"
import { Ionicons } from "@expo/vector-icons"

export const SearchBar: React.FC = () => {
  return (
    <View style={styles.container}>
      <Ionicons name="search" size={20} color="#B4232A" style={styles.searchIcon} />
      <TextInput
        style={styles.input}
        placeholder="البحث عن أماكن، مطاعم..."
        placeholderTextColor="#9CA3AF"
        textAlign="right"
      />
      <TouchableOpacity activeOpacity={0.7} style={styles.filterBtn}>
        <Ionicons name="options-outline" size={20} color="#9CA3AF" />
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row-reverse", // RTL layout
    alignItems: "center",
    backgroundColor: "rgba(26, 28, 46, 0.6)",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
    marginHorizontal: 16,
    marginVertical: 12,
  },
  searchIcon: {
    marginLeft: 8,
  },
  input: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 15,
    paddingVertical: 2,
  },
  filterBtn: {
    padding: 4,
  },
})
