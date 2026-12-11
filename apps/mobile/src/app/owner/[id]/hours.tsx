import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import type { OwnerPlace, PlaceHoursException } from '@hawaleak/types'
import {
  AppText,
  Button,
  ErrorState,
  IconButton,
  ListRow,
  ListSection,
  SectionHeader,
  SegmentedControl,
  Sheet,
  TextField,
} from '@/components/ui'
import { FormPage } from '@/components/staff/FormPage'
import { DateSelect } from '@/components/owner/DateSelect'
import { HoursEditor } from '@/components/staff/HoursEditor'
import { TimeSelect } from '@/components/staff/TimeSelect'
import { ScreenSkeleton } from '@/components/states/ListStates'
import { useOwnerPlace, useSetOwnerHours } from '@/hooks/useOwner'
import { useSaveFeedback } from '@/hooks/useSaveFeedback'
import { hasMultiSession } from '@/lib/doctorForm'
import { cairoDay } from '@/lib/format'
import { fromWeekly, toWeekly, type HoursForm } from '@/lib/hoursForm'
import {
  draftFromException,
  draftToException,
  emptyExceptionDraft,
  exceptionLabel,
  sortExceptions,
  type ExceptionDraft,
} from '@/lib/ownerHours'
import { space, useTheme } from '@/theme'

const DAY_KIND = [
  { value: 'closed', label: 'مقفول' },
  { value: 'hours', label: 'مواعيد مختلفة' },
] as const

export default function OwnerHoursScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data: place, isPending, isError, refetch } = useOwnerPlace(id)
  if (isPending) return <ScreenSkeleton />
  if (isError || !place)
    return (
      <View style={styles.pad}>
        <ErrorState onRetry={refetch} />
      </View>
    )
  return <HoursBody place={place} />
}

function HoursBody({ place }: { place: OwnerPlace }) {
  const { colors } = useTheme()
  const save = useSetOwnerHours(place.id)
  const feedback = useSaveFeedback()
  const rows = place.hours ?? []
  // The editor holds one interval a day; a midday break can't round-trip, so it is kept as is.
  const locked = hasMultiSession(rows)
  const [weekly, setWeekly] = useState<HoursForm>(() => fromWeekly(rows))
  const [exceptions, setExceptions] = useState<PlaceHoursException[]>(place.hoursExceptions ?? [])
  const [draft, setDraft] = useState<ExceptionDraft | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [draftError, setDraftError] = useState<string | null>(null)
  const today = cairoDay(new Date()).key
  const patch = (p: Partial<ExceptionDraft>) => setDraft((d) => (d ? { ...d, ...p } : d))

  const openDraft = (next: ExceptionDraft, index: number | null) => {
    setDraft(next)
    setEditing(index)
    setDraftError(null)
  }
  const closeDraft = () => {
    setDraft(null)
    setEditing(null)
    setDraftError(null)
  }
  const commitDraft = () => {
    if (!draft) return
    const result = draftToException(draft)
    if (typeof result === 'string') return setDraftError(result)
    setExceptions((list) =>
      editing === null ? [...list, result] : list.map((e, i) => (i === editing ? result : e)),
    )
    closeDraft()
  }

  const submit = () =>
    save.mutate(
      { weekly: locked ? rows : toWeekly(weekly), exceptions: sortExceptions(exceptions) },
      feedback.handlers,
    )

  return (
    <FormPage
      title="مواعيد الشغل"
      kicker="مكاني"
      error={feedback.error}
      footer={<Button label="حفظ" size="lg" fullWidth loading={save.isPending} onPress={submit} />}
    >
      <View style={styles.section}>
                {locked ? (
          <AppText variant="bodyLarge" color="ink2">
            مواعيدكم فيها أكتر من فترة في اليوم. كلم فريق حواليك لتعديلها، وتقدر تضيف إجازات من تحت.
          </AppText>
        ) : (
          <HoursEditor value={weekly} onChange={setWeekly} />
        )}
      </View>

      <View style={styles.section}>
        <SectionHeader title="إجازات ومواعيد خاصة" />
        <AppText variant="caption" color="ink2">
          زي العيد أو رمضان أو يوم مقفول. بتغلب على المواعيد العادية في الأيام دي.
        </AppText>
        {exceptions.length > 0 ? (
          <ListSection>
            {exceptions.map((e, i) => (
              <ListRow
                key={`${e.startsOn}-${i}`}
                title={exceptionLabel(e)}
                onPress={() => openDraft(draftFromException(e), i)}
                trailing={
                  <IconButton
                    icon="trash-outline"
                    color={colors.danger}
                    accessibilityLabel="شيل"
                    onPress={() => setExceptions((list) => list.filter((_, j) => j !== i))}
                  />
                }
              />
            ))}
          </ListSection>
        ) : null}
        <Button
          label="ضيف إجازة أو مواعيد خاصة"
          variant="secondary"
          icon="add"
          onPress={() => openDraft(emptyExceptionDraft(today), null)}
        />
      </View>

      <Sheet
        visible={draft !== null}
        onClose={closeDraft}
        title={editing === null ? 'إجازة أو مواعيد خاصة' : 'تعديل'}
      >
        {draft ? (
          <View style={styles.sheet}>
            <TextField
              label="الاسم (اختياري)"
              placeholder="رمضان، عيد، تجديد..."
              maxLength={60}
              value={draft.label}
              onChangeText={(label) => patch({ label })}
            />
            <View style={styles.pair}>
              <DateSelect
                label="من يوم"
                value={draft.startsOn}
                onChange={(startsOn) =>
                  patch({ startsOn, endsOn: draft.endsOn < startsOn ? startsOn : draft.endsOn })
                }
              />
              <DateSelect
                label="لحد يوم"
                value={draft.endsOn}
                from={draft.startsOn}
                onChange={(endsOn) => patch({ endsOn })}
              />
            </View>
            <SegmentedControl
              options={DAY_KIND}
              value={draft.closed ? 'closed' : 'hours'}
              onChange={(kind) => patch({ closed: kind === 'closed' })}
            />
            {!draft.closed ? (
              <View style={styles.pair}>
                <TimeSelect label="بيفتح" value={draft.opens} onChange={(opens) => patch({ opens })} />
                <TimeSelect
                  label="بيقفل"
                  closing
                  value={draft.closes}
                  onChange={(closes) => patch({ closes })}
                />
              </View>
            ) : null}
            {draftError ? (
              <AppText variant="caption" color="danger">
                {draftError}
              </AppText>
            ) : null}
            <Button
              label={editing === null ? 'ضيف' : 'تمام'}
              size="lg"
              fullWidth
              onPress={commitDraft}
            />
          </View>
        ) : null}
      </Sheet>
    </FormPage>
  )
}

const styles = StyleSheet.create({
  pad: { padding: space.lg },
  section: { gap: space.md },
  sheet: { gap: space.md },
  pair: { flexDirection: 'row', gap: space.sm },
})
