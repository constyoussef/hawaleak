import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useBusinessAuth } from '@/i18n/businessAuth'
import { space } from '@/theme'
import { AppText } from './AppText'
import { Button } from './Button'
import { Sheet } from './Sheet'
import { TextField } from './TextField'

interface Props {
  visible: boolean
  title: string
  message: string
  confirmLabel: string
  cancelLabel?: string
  /** Red confirm button, for removals and other hard-to-undo steps. */
  destructive?: boolean
  busy?: boolean
  /** The confirm button stays off until the user types exactly this. */
  typeToConfirm?: string
  /** An error from the last try, kept visible inside the sheet. */
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
}

/** A confirmation in a bottom sheet (no system Alert, so it reads the same in Arabic RTL). */
export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive,
  busy,
  typeToConfirm,
  error,
  onConfirm,
  onCancel,
}: Props) {
  const auth = useBusinessAuth()
  const resolvedCancel = cancelLabel ?? auth.ui.cancel
  const [typed, setTyped] = useState('')
  useEffect(() => {
    if (!visible) setTyped('')
  }, [visible])
  const locked = typeToConfirm !== undefined && typed.trim() !== typeToConfirm.trim()
  return (
    <Sheet visible={visible} onClose={onCancel} title={title}>
      <AppText variant="body" tone="ink2">
        {message}
      </AppText>
      {typeToConfirm !== undefined ? (
        <TextField
          label={auth.ui.typeToConfirmPrompt({ text: typeToConfirm })}
          value={typed}
          onChangeText={setTyped}
          editable={!busy}
        />
      ) : null}
      {error ? (
        <AppText variant="bodySmall" tone="danger" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
      <View style={{ gap: space.sm }}>
        <Button
          label={confirmLabel}
          variant={destructive ? 'danger' : 'primary'}
          disabled={locked}
          loading={busy}
          onPress={onConfirm}
        />
        <Button label={resolvedCancel} variant="secondary" disabled={busy} onPress={onCancel} />
      </View>
    </Sheet>
  )
}
