import { StyleSheet, View } from 'react-native'
import { useUiStrings } from '@/i18n/ui'
import { space } from '@/theme'
import { Button } from './Button'
import { Sheet } from './Sheet'
import { Text } from './Text'

export interface ConfirmDialogProps {
  visible: boolean
  title: string
  message?: string
  confirmLabel: string
  cancelLabel?: string
  /** Destructive confirm: destructive Button (dangerSoft / danger) instead of the primary. */
  destructive?: boolean
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Confirm / cancel on a Sheet (surface, xl radius, overlay elevation). */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ui = useUiStrings()
  const resolvedCancel = cancelLabel ?? ui.cancel
  return (
    <Sheet visible={visible} onClose={onCancel}>
      <View style={styles.body}>
        <Text variant="sectionHeading" accessibilityRole="header">
          {title}
        </Text>
        {message ? (
          <Text variant="body" color="ink2">
            {message}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        <Button
          label={confirmLabel}
          variant={destructive ? 'destructive' : 'primary'}
          size="lg"
          fullWidth
          loading={loading}
          onPress={onConfirm}
        />
        <Button label={resolvedCancel} variant="secondary" size="lg" fullWidth onPress={onCancel} />
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
  actions: { gap: space.sm },
})
