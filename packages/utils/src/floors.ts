/**
 * One floor vocabulary for the admin, the staff tool and the consumer app
 * (BL1.5b / BL1.6). Framework-free: no imports. `level`: 0 ground,
 * -1 basement, 1 first ... `label` is the English text, `labelAr` the
 * Arabic one; the API keeps both.
 */
export interface FloorChip {
  /** Short text on the chip: B1, G, M, 1, 2 ... */
  key: string
  level: number
  label: string
  labelAr: string
}

const ORDINALS_EN = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"]
/** Floor names as the quick chips and the API store them ("الأول" ...). */
const ORDINALS_AR = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"]

export const FLOOR_CHIPS: readonly FloorChip[] = [
  { key: "B1", level: -1, label: "Basement", labelAr: "بدروم" },
  { key: "G", level: 0, label: "Ground", labelAr: "أرضي" },
  // A mezzanine shares level 0 with the ground floor; the Arabic label keeps them apart.
  { key: "M", level: 0, label: "Mezzanine", labelAr: "ميزانين" },
  ...ORDINALS_EN.map((label, i) => ({ key: String(i + 1), level: i + 1, label, labelAr: ORDINALS_AR[i] })),
]

export type FloorBody = { level: number; label: string; labelAr: string }

/** The chip's floor as the API body (`POST /buildings/:id/floors`). */
export function floorFromChip(key: string): FloorBody | null {
  const chip = FLOOR_CHIPS.find((c) => c.key === key)
  return chip ? { level: chip.level, label: chip.label, labelAr: chip.labelAr } : null
}

/**
 * A custom floor from what the collector typed: an Arabic label and a level
 * (Arabic-Indic digits and a leading minus are fine). null when the label is
 * empty or the level is not a whole number in the API's -5..60 range.
 */
export function customFloor(labelAr: string, levelText: string): FloorBody | null {
  const label = labelAr.trim()
  const digits = levelText
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[−–—]/g, "-")
  if (!label || !/^-?\d{1,2}$/.test(digits)) return null
  const level = Number(digits)
  if (level < -5 || level > 60) return null
  return { level, label: "", labelAr: label }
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

/** Arabic floor names by level for the consumer profile (BL1.6c). */
const LEVEL_NAMES_AR: Record<number, string> = {
  [-2]: "البدروم التاني",
  [-1]: "البدروم",
  0: "الدور الأرضي",
  1: "الدور الأول",
  2: "الدور التاني",
  3: "الدور التالت",
  4: "الدور الرابع",
  5: "الدور الخامس",
  6: "الدور السادس",
  7: "الدور السابع",
  8: "الدور التامن",
  9: "الدور التاسع",
  10: "الدور العاشر",
}

const toArabicIndic = (n: number) => String(n).replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d)))

/**
 * How a floor reads in Arabic: its own `labelAr` when set, else by level:
 * 0 "الدور الأرضي", -1 "البدروم", -2 "البدروم التاني", 1 "الدور الأول" ...
 * 10 "الدور العاشر", above 10 "الدور ١١" (Arabic-Indic digits), below -2
 * "البدروم ٣" style.
 */
export function formatFloorAr(floor: { level: number; labelAr?: string | null }): string {
  const own = floor.labelAr?.trim()
  if (own) return own
  const named = LEVEL_NAMES_AR[floor.level]
  if (named) return named
  if (floor.level > 10) return `الدور ${toArabicIndic(floor.level)}`
  return `البدروم ${toArabicIndic(Math.abs(floor.level))}`
}
