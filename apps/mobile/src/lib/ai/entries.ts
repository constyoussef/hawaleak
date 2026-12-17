/**
 * Entry keys (`/ai?q=…&t=…`, `/ai?c=…`) already handled, kept outside any
 * component: a remount of the workspace (flag or session re-check) must never
 * send the same entry twice. Every entry tap carries its own `t`, so the same
 * words can still be asked again later.
 */
const handled = new Set<string>()

/** True the first time a key is seen, false after. */
export function claimEntry(key: string): boolean {
  if (handled.has(key)) return false
  handled.add(key)
  return true
}

export function resetEntriesForTests(): void {
  handled.clear()
}
