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
import { useOwnerStrings } from '@/i18n/owner'
import { space, useTheme } from '@/theme'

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
  const t = useOwnerStrings()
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
      title={t.hours.title}
      kicker={t.common.myPlace}
      error={feedback.error}
      footer={<Button label={t.common.save} size="lg" fullWidth loading={save.isPending} onPress={submit} />}
    >
      <View style={styles.section}>
                {locked ? (
          <AppText variant="bodyLarge" color="ink2">
            {t.hours.multiSessionNote}
          </AppText>
        ) : (
          <HoursEditor value={weekly} onChange={setWeekly} />
        )}
      </View>

      <View style={styles.section}>
        <SectionHeader title={t.hours.exceptionsHeading} />
        <AppText variant="caption" color="ink2">
          {t.hours.exceptionsHelper}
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
                    accessibilityLabel={t.hours.removeExceptionA11y}
                    onPress={() => setExceptions((list) => list.filter((_, j) => j !== i))}
                  />
                }
              />
            ))}
          </ListSection>
        ) : null}
        <Button
          label={t.hours.addExceptionButton}
          variant="secondary"
          icon="add"
          onPress={() => openDraft(emptyExceptionDraft(today), null)}
        />
      </View>

      <Sheet
        visible={draft !== null}
        onClose={closeDraft}
        title={editing === null ? t.hours.addSheetTitle : t.hours.editSheetTitle}
      >
        {draft ? (
          <View style={styles.sheet}>
            <TextField
              label={t.hours.labelOptional}
              placeholder={t.hours.labelPlaceholder}
              maxLength={60}
              value={draft.label}
              onChangeText={(label) => patch({ label })}
            />
            <View style={styles.pair}>
              <DateSelect
                label={t.hours.fromDateLabel}
                value={draft.startsOn}
                onChange={(startsOn) =>
                  patch({ startsOn, endsOn: draft.endsOn < startsOn ? startsOn : draft.endsOn })
                }
              />
              <DateSelect
                label={t.hours.toDateLabel}
                value={draft.endsOn}
                from={draft.startsOn}
                onChange={(endsOn) => patch({ endsOn })}
              />
            </View>
            <SegmentedControl
              options={[
                { value: 'closed', label: t.hours.closedOption },
                { value: 'hours', label: t.hours.customHoursOption },
              ]}
              value={draft.closed ? 'closed' : 'hours'}
              onChange={(kind) => patch({ closed: kind === 'closed' })}
            />
            {!draft.closed ? (
              <View style={styles.pair}>
                <TimeSelect label={t.hours.opensLabel} value={draft.opens} onChange={(opens) => patch({ opens })} />
                <TimeSelect
                  label={t.hours.closesLabel}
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
              label={editing === null ? t.hours.addButton : t.hours.doneButton}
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
