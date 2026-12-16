import { StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Text } from '@/components/ui'
import { AnimatedPressable, useAnimatedPress } from '@/components/ui/usePress'
import { radius, space } from '@/theme'
import type { PrimaryActionProps } from '../shared/ActionBar'
import type { Tint } from '../shared/tint'

/** The primary button of a world's action bar: a solid fill of the world's tint with its readable text colour. */
export function TintButton({ tint, label, icon, accessibilityLabel, onPress, style }: PrimaryActionProps & { tint: Tint }) {
  const { handlers, animatedStyle } = useAnimatedPress()
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      {...handlers}
      style={[styles.base, { backgroundColor: tint.solid }, animatedStyle, style]}
    >
      <View style={styles.content}>
        <Ionicons name={icon} size={20} color={tint.onSolid} />
        <Text variant="label" dense numberOfLines={1} style={{ color: tint.onSolid }}>
          {label}
        </Text>
      </View>
    </AnimatedPressable>
  )
}

const styles = StyleSheet.create({
  base: { minHeight: 56, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, paddingHorizontal: space.xl },
  content: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
})
