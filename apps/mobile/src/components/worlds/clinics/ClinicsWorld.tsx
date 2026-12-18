import { useMemo, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import type { Category, PublicDoctor, PublicPlace } from '@hawaleak/types'
import { Chip, Text } from '@/components/ui'
import { DoctorCard } from '@/components/doctors/DoctorCard'
import { GroupedItem } from '@/components/places/GroupedItem'
import { flattenDoctors, useDoctors } from '@/hooks/useDoctors'
import { useCategories } from '@/hooks/useCategories'
import { attributeFilterChips } from '@/lib/categories'
import { todayDefaultOn } from '@/lib/doctors'
import { doctorsCount, placesCount } from '@/lib/plurals'
import { useWorldsStrings } from '@/i18n/worlds'
import { space, useThemedStyles, type Theme } from '@/theme'
import type { WorldListProps } from '../world'
import { isCollecting, useCategoryCount } from '../shared/Collecting'
import { PlaceRow } from '../shared/PlaceRow'
import { useTint } from '../shared/tint'
import { useWorldFilters, useWorldList } from '../shared/useWorldFilters'
import { WorldFlatList } from '../shared/WorldFlatList'
import { ClinicsHeader, type ClinicsTab } from './ClinicsHeader'

export type { ClinicsTab }

/** The clinic category (the one that supports doctors), for the `/doctors` entry that has no category in its route. */
export function useClinicCategory(): Category | undefined {
  const categories = useCategories()
  return categories.find((c) => c.supportsDoctors) ?? categories.find((c) => c.slug === 'clinic')
}

/** `/category/clinic`: the clinics tab first. */
export function ClinicsWorld({ category, openNowParam }: WorldListProps) {
  return <ClinicsExperience category={category} initialTab="clinics" openNowParam={openNowParam} />
}

/**
 * "Who do you need to see?": choose by need. One world with two entries (`/doctors` opens
 * the doctors tab, `/category/clinic` the clinics tab). One list stays
 * mounted: the tab only switches its data, rows and filters, so a tap never
 * throws the user back to the top. Both queries and both filter states live
 * here, so nothing resets when the tab changes.
 */
export function ClinicsExperience({
  category,
  initialTab,
  openNowParam,
}: {
  category: Category
  initialTab: ClinicsTab
  openNowParam?: string
}) {
  const styles = useThemedStyles(makeStyles)
  const t = useWorldsStrings()
  const [tab, setTab] = useState<ClinicsTab>(initialTab)
  const tint = useTint(category.colorKey)
  const count = useCategoryCount(category.slug)
  const filters = useWorldFilters({ openNowParam, openNowDefault: false })
  const { flags, attrs, toggleFlag, toggleAttr, clear, anyFilter } = filters
  const clinics = useWorldList(category, filters, { enabled: tab === 'clinics' })
  const [today, setToday] = useState(todayDefaultOn())
  const doctorQuery = useDoctors({ today }, { enabled: tab === 'doctors' })
  const doctorData = useMemo(() => flattenDoctors(doctorQuery.data), [doctorQuery.data])
  const chips = useMemo(() => attributeFilterChips(category.attributes), [category])
  const collecting = isCollecting({ count, pending: clinics.query.isPending && tab === 'clinics', loaded: clinics.items.length })

  const header = (
    <>
      <ClinicsHeader tint={tint} tab={tab} onTab={setTab} collecting={collecting} />
      {collecting ? null : tab === 'clinics' ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chips}>
            <Chip label={t.common.openNow} selected={flags.openNow} onPress={() => toggleFlag('openNow')} />
            {chips.map((c) => (
              <Chip key={c.id} label={c.label} selected={attrs[c.key] === c.value} onPress={() => toggleAttr(c)} />
            ))}
          </ScrollView>
          {!clinics.query.isPending && clinics.total > 0 ? (
            <Text variant="caption" color="ink2" style={styles.count}>
              {placesCount(clinics.total)}
            </Text>
          ) : null}
        </>
      ) : (
        <View style={styles.chips}>
          <Chip label={t.clinics.seeingTodayChip} selected={today} onPress={() => setToday((v) => !v)} />
          {!doctorQuery.isPending && doctorData.total > 0 ? (
            <Text variant="caption" color="ink2">
              {doctorsCount(doctorData.total)}
            </Text>
          ) : null}
        </View>
      )}
    </>
  )

  const doctorList = {
    query: doctorQuery,
    items: doctorData.items,
    refreshing: doctorQuery.isRefetching && !doctorQuery.isFetchingNextPage,
    loadMore: () => {
      if (doctorQuery.hasNextPage && !doctorQuery.isFetchingNextPage) doctorQuery.fetchNextPage()
    },
  }

  if (tab === 'clinics') {
    return (
      <WorldFlatList<PublicPlace>
        category={category}
        tint={tint}
        list={clinics}
        data={clinics.items}
        header={header}
        collecting={collecting}
        anyFilter={anyFilter}
        onClear={clear}
        renderItem={(p) => (
          <View style={styles.placeCard}>
            <PlaceRow place={p} tint={tint} />
          </View>
        )}
        empty={{
          title: t.clinics.emptyClinicsTitle,
          helper: t.clinics.emptyClinicsHelper,
          helperFiltered: t.clinics.emptyClinicsFilteredHelper,
        }}
      />
    )
  }
  return (
    <WorldFlatList<PublicDoctor>
      category={category}
      tint={tint}
      list={doctorList}
      data={doctorData.items}
      header={header}
      collecting={false}
      anyFilter={today}
      onClear={() => setToday(false)}
      renderItem={(d, i) => (
        <GroupedItem index={i}>
          <DoctorCard doctor={d} />
        </GroupedItem>
      )}
      empty={{
        title: t.clinics.emptyDoctorsTitle,
        helper: t.clinics.emptyDoctorsHelper,
        helperFiltered: t.clinics.emptyDoctorsFilteredHelper,
      }}
    />
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    placeCard: { paddingHorizontal: space.lg, paddingTop: space.md },
    chipsScroll: { flexGrow: 0 },
    chips: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.sm },
    count: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  })
