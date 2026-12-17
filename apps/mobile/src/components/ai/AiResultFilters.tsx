import { ScrollView, StyleSheet, View } from 'react-native'
import { AiChip } from './AiChip'
import { ai } from '@/i18n/ai'
import { useCategories } from '@/hooks/useCategories'
import { filterOptions, type ResultFilters } from '@/lib/ai/filters'
import { space } from '@/theme'
import { lookFor } from './AiPlaceResults'
import type { PlaceCardItem } from '@/lib/ai/types'

export interface AiResultFiltersProps {
  /** All the cards of the message (not the filtered ones): the chips are built from these. */
  cards: ReadonlyArray<PlaceCardItem>
  value: ResultFilters
  onChange: (next: ResultFilters) => void
}

/** Compact chips above the latest results: open now, distance, category. Each toggles; client-side only, kept nowhere. */
export function AiResultFilters({ cards, value, onChange }: AiResultFiltersProps) {
  const known = useCategories()
  const { enabled, hasDistance, categories } = filterOptions(cards)
  if (!enabled) return null
  const distance = (km: 1 | 3, label: string) => (
    <AiChip
      key={`km${km}`}
      label={label}
      icon="navigate-outline"
      selected={value.maxKm === km}
      onPress={() => onChange({ ...value, maxKm: value.maxKm === km ? null : km })}
    />
  )
  return (
    <View accessibilityLabel={ai.filter.label}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        keyboardShouldPersistTaps="handled"
      >
        <AiChip
          label={ai.filter.openNow}
          icon="time-outline"
          selected={value.openNow}
          onPress={() => onChange({ ...value, openNow: !value.openNow })}
        />
        {hasDistance ? distance(1, ai.filter.within1) : null}
        {hasDistance ? distance(3, ai.filter.within3) : null}
        {categories.length > 1
          ? categories.map((slug) => {
              const look = lookFor(slug, known)
              return (
                <AiChip
                  key={slug}
                  label={look.label ?? slug}
                  selected={value.category === slug}
                  onPress={() =>
                    onChange({
                      ...value,
                      category: value.category === slug ? null : slug,
                    })
                  }
                />
              )
            })
          : null}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm, paddingVertical: space.xs },
})
