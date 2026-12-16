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
import { currentFix, gpsFailedMessage, type GpsFix } from '@/lib/gpsFix'
import { useBuildingDetail, useCreateBuilding, useLinkPlace, useNearbyBuildings } from '@/hooks/useBuildings'
import { isStaff, useAuthStore } from '@/store/useAuthStore'
import { space } from '@/theme'
import { useLocale } from '@hawaleak/i18n'
import { useStaffStrings } from '@/i18n/staff'

type Stage = 'ask' | 'pick' | 'details' | 'done'
type EntranceChoice = { id: string } | 'new' | null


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
  const { locale } = useLocale()
  const b = useStaffStrings().building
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
      setError(gpsFailedMessage(locale))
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
      setError(buildingErrorMessage(e, locale))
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
        setError(gpsFailedMessage(locale))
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
      setError(buildingErrorMessage(e, locale))
    }
  }

  if (stage === 'done')
    return (
      <Surface style={styles.card}>
        <Text variant="bodyLarge">{b.linked}</Text>
      </Surface>
    )

  if (stage === 'ask')
    return (
      <Surface style={styles.card}>
        <Text variant="label" accessibilityRole="header">
          {b.ask}
        </Text>
        {current ? (
          <Text variant="caption" color="ink2">
            {current}
          </Text>
        ) : null}
        <View style={styles.row}>
          <Button label={b.yes} onPress={() => setStage('pick')} />
          <Button label={b.no} variant="plain" onPress={() => setStage('done')} />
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
            {b.pick}
          </Text>
          {nearby.isPending ? <Text color="ink2">{b.searching}</Text> : null}
          {nearby.isError ? <Banner variant="warning" message={b.nearbyFailed} /> : null}
          {(candidates ?? nearby.data ?? []).length > 0 ? (
            <ListSection>
              {(candidates ?? nearby.data ?? []).map((c) => (
                <ListRow key={c.id} title={buildingTitle(c, locale)} subtitle={b.distance({ meters: Math.round(c.distanceM) })} onPress={() => choose(c.id)} />
              ))}
            </ListSection>
          ) : null}
          <TextField label={b.newName} value={newName} onChangeText={setNewName} />
          {candidates ? (
            <Button label={b.reallyNew} loading={busy} onPress={() => makeBuilding(true)} />
          ) : (
            <Button label={b.create} variant="secondary" loading={busy} onPress={() => makeBuilding(false)} />
          )}
          <Text variant="caption" color="ink2">
            {b.createNote}
          </Text>
        </>
      ) : (
        <>
          <Text variant="label" accessibilityRole="header">
            {detail.data ? buildingTitle(detail.data, locale) : b.building}
          </Text>
          {detail.isError ? <Banner variant="warning" message={b.openFailed} /> : null}
          <Text variant="label" color="ink2">
            {b.floor}
          </Text>
          <View style={styles.wrap}>
            {FLOOR_CHOICES.map((c) => (
              <Chip
                key={c.key}
                label={locale === 'ar' ? c.labelAr : c.label}
                selected={floor?.kind === 'chip' && floor.key === c.key}
                onPress={() => {
                  setCustomOpen(false)
                  setFloor(floor?.kind === 'chip' && floor.key === c.key ? null : { kind: 'chip', key: c.key })
                }}
              />
            ))}
            <Chip
              label={b.otherFloor}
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
                <TextField label={b.floorName} value={floor.label} onChangeText={(label) => setFloor({ ...floor, label })} />
              </View>
              <View style={styles.level}>
                <TextField label={b.floorNumber} keyboardType="numbers-and-punctuation" ltr value={floor.level} onChangeText={(level) => setFloor({ ...floor, level })} />
              </View>
            </View>
          ) : null}
          {!floorReady ? <Text variant="caption" color="closingSoon">{b.floorHint}</Text> : null}
          <TextField label={b.unit} value={unit} onChangeText={setUnit} />
          <Text variant="label" color="ink2">
            {b.door}
          </Text>
          <View style={styles.wrap}>
            {(detail.data?.entrances ?? []).map((e) => (
              <Chip
                key={e.id}
                label={e.descriptionAr || b.entrance[e.kind]}
                selected={typeof entrance === 'object' && entrance !== null && entrance.id === e.id}
                onPress={() => setEntrance({ id: e.id })}
              />
            ))}
            <Chip label={b.newDoor} selected={entrance === 'new'} onPress={() => setEntrance('new')} />
            <Chip label={b.noDoor} selected={entrance === null} onPress={() => setEntrance(null)} />
          </View>
          <ListSection>
            <SwitchField title={b.useBuildingPoint} subtitle={b.useBuildingPointNote} value={useBuildingPoint} onChange={setUseBuildingPoint} />
          </ListSection>
          <Button label={b.link} size="lg" fullWidth loading={busy || link.isPending} disabled={!detail.data || !floorReady} onPress={save} />
        </>
      )}
      {error ? <Banner variant="warning" message={error} /> : null}
      <Button label={b.back} variant="plain" onPress={() => setStage(stage === 'details' ? 'pick' : 'ask')} />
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
