import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Banner, Button, Chip, ListRow, ListSection, Surface, Text, TextField } from '@/components/ui'
import { SwitchField } from './SwitchField'
import {
  FLOOR_CHOICES,
  buildingErrorMessage,
  buildingTitle,
  floorBodyOf,
  nearbyCandidates,
  type BuildingCandidate,
  type FloorChoice,
} from '@/lib/buildingLink'
import { GPS_FAILED_MESSAGE, currentFix, type GpsFix } from '@/lib/gpsFix'
import { useBuildingDetail, useCreateBuilding, useLinkPlace, useNearbyBuildings } from '@/hooks/useBuildings'
import { isStaff, useAuthStore } from '@/store/useAuthStore'
import { space } from '@/theme'

type Stage = 'ask' | 'pick' | 'details' | 'done'
type EntranceChoice = { id: string } | 'new' | null

const ENTRANCE_KIND_AR = { MAIN: 'الباب الرئيسي', SIDE: 'باب جانبي', BACK: 'باب خلفي', SHOP_FRONT: 'واجهة المحل', OTHER: 'باب' } as const

interface BuildingStepProps {
  placeId: string
  /** The place's saved point: where to look for buildings. */
  lat: number
  lng: number
  /** How the place is linked now (edit screen), shown before asking. */
  current?: string
}

/**
 * "Is this place inside a building?" for staff, after a save and on the
 * edit screen: pick or create the building, then floor, unit and entrance.
 * Renders nothing for anyone who is not staff (owners never see it).
 */
export function BuildingStep(props: BuildingStepProps) {
  const user = useAuthStore((s) => s.user)
  if (!isStaff(user)) return null
  return <StaffBuildingStep {...props} />
}

function StaffBuildingStep({ placeId, lat, lng, current }: BuildingStepProps) {
  const [stage, setStage] = useState<Stage>('ask')
  const [buildingId, setBuildingId] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [candidates, setCandidates] = useState<BuildingCandidate[] | null>(null)
  const [newName, setNewName] = useState('')
  const [floor, setFloor] = useState<FloorChoice | null>(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [unit, setUnit] = useState('')
  const [entrance, setEntrance] = useState<EntranceChoice>(null)
  const [useBuildingPoint, setUseBuildingPoint] = useState(false)
  const [gps, setGps] = useState(false)

  const nearby = useNearbyBuildings(lat, lng, stage === 'pick')
  const detail = useBuildingDetail(stage === 'details' ? buildingId : undefined)
  const create = useCreateBuilding()
  const link = useLinkPlace()

  const choose = (id: string) => {
    setBuildingId(id)
    setCandidates(null)
    setError(null)
    setStage('details')
  }

  const makeBuilding = async (confirmNew: boolean) => {
    setError(null)
    setGps(true)
    let fix: GpsFix
    try {
      fix = await currentFix()
    } catch {
      setError(GPS_FAILED_MESSAGE)
      return
    } finally {
      setGps(false)
    }
    try {
      const made = await create.mutateAsync({ fix, nameAr: newName, confirmNew })
      choose(made.building.id)
      setEntrance({ id: made.entranceId })
    } catch (e) {
      const found = nearbyCandidates(e)
      if (found) setCandidates(found)
      setError(buildingErrorMessage(e))
    }
  }

  const save = async () => {
    if (!detail.data) return
    setError(null)
    let fix: GpsFix | undefined
    if (entrance === 'new') {
      setGps(true)
      try {
        fix = await currentFix()
      } catch {
        setError(GPS_FAILED_MESSAGE)
        return
      } finally {
        setGps(false)
      }
    }
    try {
      await link.mutateAsync({
        placeId,
        building: detail.data,
        floor: floorBodyOf(floor),
        unitLabel: unit,
        entrance,
        fix,
        useBuildingPoint,
      })
      setStage('done')
    } catch (e) {
      setError(buildingErrorMessage(e))
    }
  }

  if (stage === 'done')
    return (
      <Surface style={styles.card}>
        <Text variant="bodyLarge">اتربط المكان بالمبنى</Text>
      </Surface>
    )

  if (stage === 'ask')
    return (
      <Surface style={styles.card}>
        <Text variant="label" accessibilityRole="header">
          المكان ده جوه مبنى؟
        </Text>
        {current ? (
          <Text variant="caption" color="ink2">
            {current}
          </Text>
        ) : null}
        <View style={styles.row}>
          <Button label="أيوه، جوه مبنى" onPress={() => setStage('pick')} />
          <Button label="لا، على الشارع" variant="plain" onPress={() => setStage('done')} />
        </View>
      </Surface>
    )

  const busy = gps || create.isPending
  const floorReady = floor === null || floorBodyOf(floor) !== null

  return (
    <Surface style={styles.card}>
      {stage === 'pick' ? (
        <>
          <Text variant="label" accessibilityRole="header">
            اختار المبنى
          </Text>
          {nearby.isPending ? <Text color="ink2">بندوّر على المباني اللي جنبك…</Text> : null}
          {nearby.isError ? <Banner variant="warning" message="مقدرناش نجيب المباني القريبة. تقدر تعمل مبنى جديد." /> : null}
          {(candidates ?? nearby.data ?? []).length > 0 ? (
            <ListSection>
              {(candidates ?? nearby.data ?? []).map((b) => (
                <ListRow key={b.id} title={buildingTitle(b)} subtitle={`على بعد ${Math.round(b.distanceM)} م`} onPress={() => choose(b.id)} />
              ))}
            </ListSection>
          ) : null}
          <TextField label="اسم المبنى (لو موجود)" value={newName} onChangeText={setNewName} />
          {candidates ? (
            <Button label="مبنى تاني فعلاً" loading={busy} onPress={() => makeBuilding(true)} />
          ) : (
            <Button label="مبنى جديد" variant="secondary" loading={busy} onPress={() => makeBuilding(false)} />
          )}
          <Text variant="caption" color="ink2">
            المبنى الجديد بيتسجّل مكان وقفتك دلوقتي، وبابه الرئيسي هو الباب اللي أنت واقف عنده.
          </Text>
        </>
      ) : (
        <>
          <Text variant="label" accessibilityRole="header">
            {detail.data ? buildingTitle(detail.data) : 'المبنى'}
          </Text>
          {detail.isError ? <Banner variant="warning" message="مقدرناش نفتح المبنى. جرّب تاني." /> : null}
          <Text variant="label" color="ink2">
            الدور
          </Text>
          <View style={styles.wrap}>
            {FLOOR_CHOICES.map((c) => (
              <Chip
                key={c.key}
                label={c.labelAr}
                selected={floor?.kind === 'chip' && floor.key === c.key}
                onPress={() => {
                  setCustomOpen(false)
                  setFloor(floor?.kind === 'chip' && floor.key === c.key ? null : { kind: 'chip', key: c.key })
                }}
              />
            ))}
            <Chip
              label="غير كده"
              selected={customOpen}
              onPress={() => {
                setCustomOpen(true)
                setFloor({ kind: 'custom', label: '', level: '' })
              }}
            />
          </View>
          {customOpen && floor?.kind === 'custom' ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <TextField label="اسم الدور" value={floor.label} onChangeText={(label) => setFloor({ ...floor, label })} />
              </View>
              <View style={styles.level}>
                <TextField label="رقمه" keyboardType="numbers-and-punctuation" ltr value={floor.level} onChangeText={(level) => setFloor({ ...floor, level })} />
              </View>
            </View>
          ) : null}
          {!floorReady ? <Text variant="caption" color="closingSoon">اكتب اسم الدور ورقمه (من -5 لـ 60).</Text> : null}
          <TextField label="رقم الشقة أو المحل (لو موجود)" value={unit} onChangeText={setUnit} />
          <Text variant="label" color="ink2">
            الباب
          </Text>
          <View style={styles.wrap}>
            {(detail.data?.entrances ?? []).map((e) => (
              <Chip
                key={e.id}
                label={e.descriptionAr || ENTRANCE_KIND_AR[e.kind]}
                selected={typeof entrance === 'object' && entrance !== null && entrance.id === e.id}
                onPress={() => setEntrance({ id: e.id })}
              />
            ))}
            <Chip label="باب جديد هنا" selected={entrance === 'new'} onPress={() => setEntrance('new')} />
            <Chip label="من غير باب" selected={entrance === null} onPress={() => setEntrance(null)} />
          </View>
          <ListSection>
            <SwitchField title="استخدم موقع المبنى للمكان" subtitle="الدبوس هيتنقل لنقطة المبنى" value={useBuildingPoint} onChange={setUseBuildingPoint} />
          </ListSection>
          <Button label="اربط المكان" size="lg" fullWidth loading={busy || link.isPending} disabled={!detail.data || !floorReady} onPress={save} />
        </>
      )}
      {error ? <Banner variant="warning" message={error} /> : null}
      <Button label="رجوع" variant="plain" onPress={() => setStage(stage === 'details' ? 'pick' : 'ask')} />
    </Surface>
  )
}

const styles = StyleSheet.create({
  card: { padding: space.lg, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  flex: { flex: 1 },
  level: { width: 90 },
})
