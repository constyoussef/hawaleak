import { Modal, Pressable, StyleSheet, View } from 'react-native'
import { useBusinessAuth } from '@/i18n/businessAuth'
import { radius, space, useTheme } from '@/theme'
import { AppText } from './AppText'

interface Props {
  visible: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}

/** A bottom sheet over a dimmed screen. */
export function Sheet({ visible, onClose, title, children }: Props) {
  const { colors } = useTheme()
  const auth = useBusinessAuth()
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityLabel={auth.ui.close}
          onPress={onClose}
          style={{ ...StyleSheet.absoluteFill, backgroundColor: colors.ink, opacity: 0.4 }}
        />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopStartRadius: radius.xl,
            borderTopEndRadius: radius.xl,
            padding: space.lg,
            paddingBottom: space.xxl,
            gap: space.md,
          }}
        >
          <View
            style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: radius.pill, backgroundColor: colors.separator }}
          />
          <AppText variant="sectionHeading" accessibilityRole="header">
            {title}
          </AppText>
          {children}
        </View>
      </View>
    </Modal>
  )
}
