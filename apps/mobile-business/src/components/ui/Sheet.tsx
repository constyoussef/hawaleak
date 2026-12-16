import { Modal, Pressable, StyleSheet, View } from 'react-native'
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
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityLabel="إغلاق"
          onPress={onClose}
          style={{ ...StyleSheet.absoluteFill, backgroundColor: colors.ink, opacity: 0.4 }}
        />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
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
