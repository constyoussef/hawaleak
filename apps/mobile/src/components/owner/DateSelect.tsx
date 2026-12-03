import { useState } from 'react'
import { FlatList, Modal, Pressable, StyleSheet, TouchableOpacity, View } from 'react-native'
import { AppText } from '@/components/ui'
import { cairoDay } from '@/lib/format'
import { dayLabel, dayOptions } from '@/lib/ownerHours'
import { MEDIA, radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

/** A day button that opens a list of the coming days — no native picker needed. */
export function DateSelect({
  label,
  value,
  onChange,
  from,
}: {
  label: string
  value: string
  onChange: (key: string) => void
  /** First selectable day (YYYY-MM-DD); defaults to today in Cairo. */
  from?: string
}) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const [open, setOpen] = useState(false)
  const days = dayOptions(from ?? cairoDay(new Date()).key)
  // An existing exception may start before the list does; keep it visible.
  const options = days.includes(value) || !value ? days : [value, ...days]

  return (
    <>
      <TouchableOpacity style={styles.button} onPress={() => setOpen(true)} activeOpacity={0.8}>
        <AppText variant="caption" color="ink3">
          {label}
        </AppText>
        <AppText variant="headline">{value ? dayLabel(value) : 'اختار'}</AppText>
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <AppText variant="headline" style={styles.title}>
              {label}
            </AppText>
            <FlatList
              data={options}
              keyExtractor={(k) => k}
              initialScrollIndex={Math.max(0, options.indexOf(value) - 2)}
              getItemLayout={(_, i) => ({ length: 48, offset: 48 * i, index: i })}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.item, item === value && { backgroundColor: colors.brandSoft }]}
                  onPress={() => {
                    onChange(item)
                    setOpen(false)
                  }}
                >
                  <AppText variant="body" color={item === value ? 'accent' : 'ink'}>
                    {dayLabel(item)}
                  </AppText>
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
      minHeight: 56,
      borderRadius: radius.md,
      paddingHorizontal: space.md,
      paddingVertical: 6,
      backgroundColor: t.colors.surface,
      borderWidth: 1,
      borderColor: t.colors.hairline,
      justifyContent: 'center',
    },
    backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: MEDIA.dim },
    sheet: {
      maxHeight: '55%',
      backgroundColor: t.colors.surface,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingTop: space.md,
      paddingBottom: space.xxxl,
    },
    title: { textAlign: 'center', marginBottom: space.sm },
    item: { height: 48, justifyContent: 'center', paddingHorizontal: space.xxl },
  })
