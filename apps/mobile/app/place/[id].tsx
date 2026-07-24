import { Text, View } from "react-native"
import { useLocalSearchParams } from "expo-router"

export default function PlaceDetailScreen() {
  const { id } = useLocalSearchParams()
  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
      <Text>Place Detail Screen: {id}</Text>
    </View>
  )
}
