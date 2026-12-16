import { useState } from 'react'
import { useLocale } from '@hawaleak/i18n'
import { getBranchText, useBranchText } from '@/i18n/branch'
import { View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Pressable } from 'react-native'
import type { PlaceHoursException } from '@hawaleak/types'
import { AppText, Button, SegmentedControl, Sheet, TextField } from '@/components/ui'
import { setBranchHours } from '@/lib/ownerApi'
import { hasMultiSession } from '@/lib/doctorForm'
import { cairoDayKey } from '@/lib/ownerStatus'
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
import { DateSelect } from './DateSelect'
import { HoursEditor } from './HoursEditor'
import { Section, type SectionProps } from './Section'
import { TimeSelect } from './TimeSelect'
import { useSaver } from './useSaver'

/** Arabic copy, kept for tests and existing callers; the component follows the active language. */
export const HOURS_TEXT = getBranchText('ar').hours

/** Weekly hours and exceptions (PUT /owner/places/:id/hours). */
export function HoursSection({ place, onPlace, canEdit }: SectionProps) {
  const b = useBranchText()
  const HOURS_TEXT = b.hours
  const { locale } = useLocale()
  const DAY_KIND = [
    { value: 'closed', label: HOURS_TEXT.modeClosed },
    { value: 'hours', label: HOURS_TEXT.modeHours },
  ] as const
  const { colors } = useTheme()
  const saver = useSaver()
  const rows = place.hours ?? []
  // The editor holds one interval a day; a midday break can't round-trip, so it is kept as is.
  const locked = hasMultiSession(rows)
  const [weekly, setWeekly] = useState<HoursForm>(() => fromWeekly(rows))
  const [exceptions, setExceptions] = useState<PlaceHoursException[]>(place.hoursExceptions ?? [])
  const [draft, setDraft] = useState<ExceptionDraft | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [draftError, setDraftError] = useState<string | null>(null)
  const patch = (p: Partial<ExceptionDraft>) => setDraft((d) => (d ? { ...d, ...p } : d))

  const closeDraft = () => {
    setDraft(null)
    setEditing(null)
    setDraftError(null)
  }
  const commitDraft = () => {
    if (!draft) return
    const result = draftToException(draft, locale)
    if (typeof result === 'string') return setDraftError(result)
    setExceptions((list) =>
      editing === null ? [...list, result] : list.map((e, i) => (i === editing ? result : e)),
    )
    closeDraft()
  }

  const submit = async () => {
    const next = await saver.run(() =>
      setBranchHours(place.id, {
        weekly: locked ? rows : toWeekly(weekly),
        exceptions: sortExceptions(exceptions),
      }),
    )
    if (next) onPlace(next)
  }

  if (!canEdit) {
    return (
      <Section title={HOURS_TEXT.title}>
        <AppText variant="bodySmall" tone="ink2">
          {rows.length === 0 ? HOURS_TEXT.notSet : HOURS_TEXT.viewOnly}
        </AppText>
      </Section>
    )
  }

  return (
    <Section title={HOURS_TEXT.title} error={saver.error} saved={saver.saved}>
      {locked ? (
        <AppText variant="body" tone="ink2">
          {HOURS_TEXT.locked}
        </AppText>
      ) : (
        <HoursEditor value={weekly} onChange={setWeekly} />
      )}

      <View style={{ gap: space.sm }}>
        <AppText variant="label">{HOURS_TEXT.exceptions}</AppText>
        <AppText variant="caption" tone="ink2">
          {HOURS_TEXT.exceptionsHint}
        </AppText>
        {exceptions.map((e, i) => (
          <View
            key={`${e.startsOn}-${i}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 }}
          >
            <Pressable
              accessibilityRole="button"
              style={{ flex: 1 }}
              onPress={() => {
                setDraft(draftFromException(e))
                setEditing(i)
                setDraftError(null)
              }}
            >
              <AppText variant="bodySmall">{exceptionLabel(e, locale)}</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={b.common.remove}
              hitSlop={8}
              onPress={() => setExceptions((list) => list.filter((_, j) => j !== i))}
            >
              <Ionicons name="trash-outline" size={20} color={colors.danger} />
            </Pressable>
          </View>
        ))}
        <Button
          variant="secondary"
          label={HOURS_TEXT.add}
          onPress={() => {
            setDraft(emptyExceptionDraft(cairoDayKey(new Date())))
            setEditing(null)
            setDraftError(null)
          }}
        />
      </View>

      <Button label={HOURS_TEXT.save} loading={saver.saving} onPress={() => void submit()} />

      <Sheet
        visible={draft !== null}
        onClose={closeDraft}
        title={editing === null ? HOURS_TEXT.newException : HOURS_TEXT.editException}
      >
        {draft ? (
          <View style={{ gap: space.md }}>
            <TextField
              label={HOURS_TEXT.nameLabel}
              placeholder={HOURS_TEXT.namePlaceholder}
              maxLength={60}
              value={draft.label}
              onChangeText={(label) => patch({ label })}
            />
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <DateSelect
                label={HOURS_TEXT.from}
                value={draft.startsOn}
                onChange={(startsOn) =>
                  patch({ startsOn, endsOn: draft.endsOn < startsOn ? startsOn : draft.endsOn })
                }
              />
              <DateSelect
                label={HOURS_TEXT.to}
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
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <TimeSelect label={b.common.opens} value={draft.opens} onChange={(opens) => patch({ opens })} />
                <TimeSelect label={b.common.closes} closing value={draft.closes} onChange={(closes) => patch({ closes })} />
              </View>
            ) : null}
            {draftError ? (
              <AppText variant="caption" tone="danger">
                {draftError}
              </AppText>
            ) : null}
            <Button label={editing === null ? HOURS_TEXT.addButton : HOURS_TEXT.doneButton} onPress={commitDraft} />
          </View>
        ) : null}
      </Sheet>
    </Section>
  )
}
