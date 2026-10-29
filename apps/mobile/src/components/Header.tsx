import React from 'react'
import { StyleSheet, View } from 'react-native'
import { AppText, IconButton } from '@/components/ui'
import { space } from '@/theme'

export const Header: React.FC = () => {
  return (
    <View style={styles.container}>
      <IconButton icon="notifications-outline" accessibilityLabel="الإشعارات" />

      <AppText variant="display" color="brand">
        حواليك
      </AppText>

      <IconButton
        icon="menu-outline"
        iconSize={26}
        accessibilityLabel="القائمة"
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
})
