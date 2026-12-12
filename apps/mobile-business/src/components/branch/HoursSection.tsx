import { useState } from 'react'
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

const DAY_KIND = [
  { value: 'closed', label: 'مقفول' },
  { value: 'hours', label: 'مواعيد مختلفة' },
] as const

export const HOURS_TEXT = {
  title: 'مواعيد الشغل',
  locked: 'مواعيدكم فيها أكتر من فترة في اليوم. كلم فريق حواليك لتعديلها، وتقدر تضيف إجازات من تحت.',
  exceptions: 'إجازات ومواعيد خاصة',
  exceptionsHint: 'زي العيد أو رمضان أو يوم مقفول. بتغلب على المواعيد العادية في الأيام دي.',
  add: 'ضيف إجازة أو مواعيد خاصة',
  save: 'حفظ المواعيد',
} as const

/** Weekly hours and exceptions (PUT /owner/places/:id/hours). */
export function HoursSection({ place, onPlace, canEdit }: SectionProps) {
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
    const result = draftToException(draft)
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
          {rows.length === 0 ? 'المواعيد مش متسجلة' : 'تقدر تشوف المواعيد بس، التعديل لصاحب النشاط أو المدير.'}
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
              <AppText variant="bodySmall">{exceptionLabel(e)}</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="شيل"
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
        title={editing === null ? 'إجازة أو مواعيد خاصة' : 'تعديل'}
      >
        {draft ? (
          <View style={{ gap: space.md }}>
            <TextField
              label="الاسم (اختياري)"
              placeholder="رمضان، عيد، تجديد..."
              maxLength={60}
              value={draft.label}
              onChangeText={(label) => patch({ label })}
            />
            <View style={{ flexDirection: 'row', gap: space.sm }}>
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
              <View style={{ flexDirection: 'row', gap: space.sm }}>
                <TimeSelect label="بيفتح" value={draft.opens} onChange={(opens) => patch({ opens })} />
                <TimeSelect label="بيقفل" closing value={draft.closes} onChange={(closes) => patch({ closes })} />
              </View>
            ) : null}
            {draftError ? (
              <AppText variant="caption" tone="danger">
                {draftError}
              </AppText>
            ) : null}
            <Button label={editing === null ? 'ضيف' : 'تمام'} onPress={commitDraft} />
          </View>
        ) : null}
      </Sheet>
    </Section>
  )
}
