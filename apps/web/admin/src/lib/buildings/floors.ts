/**
 * Quick-add floor chips (BL1.5b). Framework-free so the mobile tool (BL1.6b)
 * can reuse the same mapping. `level`: 0 ground, -1 basement, 1 first ...
 * `label` is the English text, `labelAr` the Arabic one; the API keeps both.
 */
export interface FloorChip {
  /** Short text on the chip: B1, G, 1, 2 ... */
  key: string
  level: number
  label: string
  labelAr: string
}

export const FLOOR_CHIPS: readonly FloorChip[] = [
  { key: "B1", level: -1, label: "Basement", labelAr: "بدروم" },
  { key: "G", level: 0, label: "Ground", labelAr: "أرضي" },
  { key: "1", level: 1, label: "First", labelAr: "الأول" },
  { key: "2", level: 2, label: "Second", labelAr: "الثاني" },
  { key: "3", level: 3, label: "Third", labelAr: "الثالث" },
  { key: "4", level: 4, label: "Fourth", labelAr: "الرابع" },
  { key: "5", level: 5, label: "Fifth", labelAr: "الخامس" },
]

/** The chip's floor as the API body (`POST /buildings/:id/floors`). */
export function floorFromChip(key: string): { level: number; label: string; labelAr: string } | null {
  const chip = FLOOR_CHIPS.find((c) => c.key === key)
  return chip ? { level: chip.level, label: chip.label, labelAr: chip.labelAr } : null
}

/** Chips whose floor the building doesn't have yet (same level and Arabic label). */
export function missingChips(floors: readonly { level: number; labelAr: string }[]): FloorChip[] {
  return FLOOR_CHIPS.filter((c) => !floors.some((f) => f.level === c.level && f.labelAr === c.labelAr))
}

type FloorLike = { level: number; label: string; labelAr: string }

/** Floors from the lowest level up (the API sorts too; this keeps local edits in order). */
export function sortFloors<T extends { level: number }>(floors: readonly T[]): T[] {
  return [...floors].sort((a, b) => a.level - b.level)
}

/**
 * A floor's name in the locale: its own label, else the other language's,
 * else a generic "level n" text made by the caller (`fallback`).
 */
export function floorName(floor: FloorLike, locale: string, fallback: (level: number) => string): string {
  const [first, second] = locale === "ar" ? [floor.labelAr, floor.label] : [floor.label, floor.labelAr]
  return first || second || fallback(floor.level)
}
