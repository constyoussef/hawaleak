/** One row of the home grid: two tiles side by side, or one wide tile. */
export interface GridRow<T> {
  items: T[]
  /** Flex weights, one per item: rows alternate 3:2 and 2:3 so the grid has a rhythm. */
  weights: number[]
  /** Taller on even rows. */
  tall: boolean
  /** A single tile spanning the row (only ever the last, when the count is odd). */
  wide: boolean
}

/**
 * Lays tiles out in rows that always close: pairs with alternating weights
 * and heights, and when the count is odd the last tile spans the full width.
 * No column ever ends short, for any number of tiles.
 */
export function layoutRows<T>(items: T[]): GridRow<T>[] {
  const rows: GridRow<T>[] = []
  for (let i = 0; i < items.length; i += 2) {
    const r = rows.length
    const pair = items.slice(i, i + 2)
    rows.push(
      pair.length === 2
        ? { items: pair, weights: r % 2 === 0 ? [3, 2] : [2, 3], tall: r % 2 === 0, wide: false }
        : { items: pair, weights: [1], tall: false, wide: true },
    )
  }
  return rows
}

export interface LeadCandidate {
  key: string
  /** Real places (or doctors) in the area. */
  count: number
}

/**
 * Which tile leads: the time-relevant one (doctors by day, pharmacies at
 * night) only if it has places; else the category with the most places open
 * now (from the loaded open-now rows, not every place); else none. A category without places never leads.
 */
export function pickLead(
  items: LeadCandidate[],
  { daytime, openCounts }: { daytime: boolean; openCounts: Record<string, number> },
): { key: string; reason: 'timely' | 'busiest' } | undefined {
  const timely = items.find((i) => i.key === (daytime ? 'doctors' : 'pharmacy'))
  if (timely && timely.count > 0) return { key: timely.key, reason: 'timely' }
  let best: { key: string; open: number } | undefined
  for (const i of items) {
    const open = openCounts[i.key] ?? 0
    if (i.count > 0 && open > 0 && (!best || open > best.open)) best = { key: i.key, open }
  }
  return best ? { key: best.key, reason: 'busiest' } : undefined
}
