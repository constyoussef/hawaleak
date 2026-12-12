import { Stack } from 'expo-router'

// Without this, Expo Router opens the alphabetically first screen (`invite`).
// Sign-in must sit at the bottom of the stack so invite can go back to it.
export const unstable_settings = { initialRouteName: 'sign-in' }

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="sign-in" />
      <Stack.Screen name="invite" />
    </Stack>
  )
}
