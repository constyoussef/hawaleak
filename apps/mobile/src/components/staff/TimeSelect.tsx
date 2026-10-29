import { useState } from 'react'
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import {
  FONT,
  MEDIA,
  radius,
  useTheme,
  useThemedStyles,
  type Theme,
} from '@/theme'
import { TIME_SLOTS, timeLabel } from '@/lib/hoursForm'

interface TimeSelectProps {
  label: string
  value: number
  onChange: (min: number) => void
  /** Offer 12:00 ص as end-of-day (1440) instead of start (0). */
  closing?: boolean
}

/** A time button that opens a half-hour list — no native picker needed. */
export function TimeSelect({
  label,
  value,
  onChange,
  closing,
}: TimeSelectProps) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const [open, setOpen] = useState(false)
  const slots = closing ? [...TIME_SLOTS.slice(1), 1440] : TIME_SLOTS

  return (
    <>
      <TouchableOpacity
        style={styles.button}
        onPress={() => setOpen(true)}
        activeOpacity={0.8}
      >
        <Text style={styles.caption}>{label}</Text>
        <Text style={styles.value}>{timeLabel(value)}</Text>
      </TouchableOpacity>
      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{label}</Text>
            <FlatList
              data={slots}
              keyExtractor={(m) => String(m)}
              initialScrollIndex={Math.max(0, slots.indexOf(value) - 3)}
              getItemLayout={(_, i) => ({
                length: 48,
                offset: 48 * i,
                index: i,
              })}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.slot,
                    item === value && { backgroundColor: colors.brandSoft },
                  ]}
                  onPress={() => {
                    onChange(item)
                    setOpen(false)
                  }}
                >
                  <Text
                    style={[
                      styles.slotText,
                      item === value && {
                        color: colors.accent,
                        fontFamily: FONT.bold,
                        writingDirection: 'rtl',
                      },
                    ]}
                  >
                    {timeLabel(item)}
                    {closing && item === 1440 ? ' (نص الليل)' : ''}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </Pressable>
      </Modal>
    </>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    button: {
      flex: 1,
      minHeight: 52,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      paddingVertical: 6,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      justifyContent: 'center',
    },
    caption: {
      color: t.colors.ink3,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 11,
    },
    value: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 17,
    },
    backdrop: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: MEDIA.dim,
    },
    sheet: {
      maxHeight: '55%',
      backgroundColor: t.colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingTop: 14,
      paddingBottom: 30,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    sheetTitle: {
      color: t.colors.ink,
      fontFamily: FONT.bold,
      writingDirection: 'rtl',
      fontSize: 16,
      textAlign: 'center',
      marginBottom: 8,
    },
    slot: { height: 48, justifyContent: 'center', paddingHorizontal: 24 },
    slotText: {
      color: t.colors.ink,
      fontFamily: FONT.regular,
      writingDirection: 'rtl',
      fontSize: 17,
    },
  })
