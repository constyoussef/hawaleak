import { useState } from 'react'
import { Alert, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import type { OwnerPlace, PlaceHoursException } from '@hawaleak/types'
import { DateSelect } from '@/components/owner/DateSelect'
import { BigButton, Field, FormFooter } from '@/components/owner/OwnerUI'
import { HoursEditor } from '@/components/staff/HoursEditor'
import { TimeSelect } from '@/components/staff/TimeSelect'
import { ErrorState, LoadingState } from '@/components/states/ListStates'
import { AppText, Surface } from '@/components/ui'
import { useOwnerPlace, useSetOwnerHours } from '@/hooks/useOwner'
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
import { radius, space, useTheme, useThemedStyles, type Theme } from '@/theme'

export default function OwnerHoursScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data: place, isPending, isError, refetch } = useOwnerPlace(id)
  if (isPending) return <LoadingState />
  if (isError || !place) return <ErrorState onRetry={refetch} />
  return <HoursBody place={place} />
}

function HoursBody({ place }: { place: OwnerPlace }) {
  const { colors } = useTheme()
  const styles = useThemedStyles(makeStyles)
  const router = useRouter()
  const save = useSetOwnerHours(place.id)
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

  const commitDraft = () => {
    if (!draft) return
    const result = draftToException(draft)
    if (typeof result === 'string') return setDraftError(result)
    setExceptions((list) =>
      editing === null ? [...list, result] : list.map((e, i) => (i === editing ? result : e)),
    )
    setDraft(null)
    setEditing(null)
    setDraftError(null)
  }

  const submit = () =>
    save.mutate(
      {
        weekly: locked ? rows : toWeekly(weekly),
        exceptions: sortExceptions(exceptions),
      },
      {
        onSuccess: () => {
          Alert.alert('اتحفظ ✓')
          router.back()
        },
        onError: () => Alert.alert('الحفظ فشل', 'اتأكد من النت وجرّب تاني.'),
      },
    )

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppText variant="headline">مواعيد الشغل</AppText>
        {locked ? (
          <AppText variant="label" color="ink2">
            مواعيدكم فيها أكتر من فترة في اليوم — كلم فريق حواليك لتعديلها. تقدر تضيف إجازات من تحت.
          </AppText>
        ) : (
          <HoursEditor value={weekly} onChange={setWeekly} />
        )}

        <AppText variant="headline" style={{ marginTop: space.lg }}>
          إجازات ومواعيد خاصة
        </AppText>
        <AppText variant="caption" color="ink2">
          زي العيد أو رمضان أو يوم مقفول. بتغلب على المواعيد العادية في الأيام دي.
        </AppText>

        {exceptions.map((e, i) => (
          <Surface key={`${e.startsOn}-${i}`} style={styles.exception}>
            <TouchableOpacity
              style={{ flex: 1 }}
              onPress={() => {
                setDraft(draftFromException(e))
                setEditing(i)
                setDraftError(null)
              }}
            >
              <AppText variant="label">{exceptionLabel(e)}</AppText>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityLabel="شيل"
              hitSlop={10}
              onPress={() => setExceptions((list) => list.filter((_, j) => j !== i))}
            >
              <Ionicons name="trash-outline" size={22} color={colors.danger} />
            </TouchableOpacity>
          </Surface>
        ))}

        {draft ? (
          <Surface style={styles.form}>
            <Field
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
              <DateSelect label="لحد يوم" value={draft.endsOn} from={draft.startsOn} onChange={(endsOn) => patch({ endsOn })} />
            </View>
            <View style={styles.pair}>
              {(
                [
                  [true, 'مقفول'],
                  [false, 'مواعيد مختلفة'],
                ] as const
              ).map(([closed, label]) => (
                <TouchableOpacity
                  key={label}
                  style={[styles.choice, draft.closed === closed && styles.choiceOn]}
                  onPress={() => patch({ closed })}
                >
                  <AppText variant="label" color={draft.closed === closed ? 'onBrand' : 'ink'}>
                    {label}
                  </AppText>
                </TouchableOpacity>
              ))}
            </View>
            {!draft.closed ? (
              <View style={styles.pair}>
                <TimeSelect label="بيفتح" value={draft.opens} onChange={(opens) => patch({ opens })} />
                <TimeSelect label="بيقفل" closing value={draft.closes} onChange={(closes) => patch({ closes })} />
              </View>
            ) : null}
            {draftError ? (
              <AppText variant="caption" color="danger">
                {draftError}
              </AppText>
            ) : null}
            <BigButton label={editing === null ? 'ضيف' : 'تمام'} onPress={commitDraft} />
            <BigButton
              label="إلغاء"
              tone="soft"
              onPress={() => {
                setDraft(null)
                setEditing(null)
                setDraftError(null)
              }}
            />
          </Surface>
        ) : (
          <BigButton
            label="+ ضيف إجازة أو مواعيد خاصة"
            tone="soft"
            onPress={() => {
              setDraft(emptyExceptionDraft(today))
              setEditing(null)
            }}
          />
        )}
      </ScrollView>
      <FormFooter>
        <BigButton label="حفظ" onPress={submit} busy={save.isPending} />
      </FormFooter>
    </View>
  )
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    content: { padding: space.lg, gap: space.md, paddingBottom: space.xxxl },
    exception: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      padding: space.lg,
    },
    form: { padding: space.lg, gap: space.md },
    pair: { flexDirection: 'row', gap: space.sm },
    choice: {
      flex: 1,
      minHeight: 48,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.surface2,
      borderWidth: 1,
      borderColor: t.colors.hairline,
    },
    choiceOn: { backgroundColor: t.colors.brand, borderColor: t.colors.brand },
  })
