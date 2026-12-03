/**
 * "Open now" from structured hours, evaluated in the place's local time
 * (Africa/Cairo — Egypt observes DST, so never use a fixed offset).
 *
 * Weekly rows are intervals in minutes from local midnight. closesMin <=
 * opensMin means the interval runs past midnight into the next day;
 * 0 → 1440 is a full day. A date-range exception replaces that day's
 * weekly hours (closed all day, or one special interval).
 */

export const PLACE_TZ = 'Africa/Cairo';
const DAY = 1440;

export interface HoursRow {
  weekday: number; // 0 = Sunday … 6 = Saturday
  opensMin: number;
  closesMin: number;
}

export interface HoursExceptionRow {
  startsOn: Date; // calendar date (time part ignored)
  endsOn: Date;
  closed: boolean;
  opensMin: number | null;
  closesMin: number | null;
}

export interface OpenStatus {
  openNow: boolean;
  /** When the current opening ends; absent when open around the clock. */
  closesAt?: string;
  /** Next opening, when closed; absent when nothing in the next week. */
  opensAt?: string;
}

type LocalDate = { y: number; m: number; d: number }; // m: 1–12

/** Local calendar date, weekday and minute-of-day of an instant in `tz`. */
export function localParts(instant: Date, tz = PLACE_TZ) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const date = { y: get('year'), m: get('month'), d: get('day') };
  return { date, weekday: weekdayOf(date), minute: get('hour') * 60 + get('minute') };
}

const weekdayOf = ({ y, m, d }: LocalDate) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const addDays = ({ y, m, d }: LocalDate, n: number): LocalDate => {
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};
const dayNumber = ({ y, m, d }: LocalDate) => Date.UTC(y, m - 1, d) / 86_400_000;
const dateDayNumber = (dt: Date) => Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()) / 86_400_000;

/** The instant at local `date` + `minute` in `tz` (DST-safe). */
export function toInstant(date: LocalDate, minute: number, tz = PLACE_TZ): Date {
  const naive = Date.UTC(date.y, date.m - 1, date.d, 0, minute);
  // Correct by the zone offset; repeat once in case the offset differs at the result (DST edges).
  let guess = naive;
  for (let i = 0; i < 2; i++) {
    const p = localParts(new Date(guess), tz);
    const asUtc = Date.UTC(p.date.y, p.date.m - 1, p.date.d, 0, p.minute);
    guess += naive - asUtc;
  }
  return new Date(guess);
}

/** The raw intervals scheduled to start on a local date (exceptions win). */
function intervalsStarting(date: LocalDate, weekly: HoursRow[], exceptions: HoursExceptionRow[]) {
  const n = dayNumber(date);
  const ex = exceptions.find((e) => dateDayNumber(e.startsOn) <= n && n <= dateDayNumber(e.endsOn));
  if (ex) {
    if (ex.closed || ex.opensMin == null || ex.closesMin == null) return [];
    return [{ opensMin: ex.opensMin, closesMin: ex.closesMin }];
  }
  const wd = weekdayOf(date);
  return weekly.filter((r) => r.weekday === wd);
}

/**
 * Open segments as absolute minutes relative to `base` local midnight,
 * for days base-1 … base+7 (so spill-over from yesterday is included).
 */
function segments(base: LocalDate, weekly: HoursRow[], exceptions: HoursExceptionRow[]) {
  const out: [number, number][] = [];
  for (let k = -1; k <= 7; k++) {
    for (const { opensMin, closesMin } of intervalsStarting(addDays(base, k), weekly, exceptions)) {
      const start = k * DAY + opensMin;
      const end = k * DAY + (closesMin <= opensMin ? closesMin + DAY : closesMin);
      out.push([start, end]);
    }
  }
  // Merge touching/overlapping segments (e.g. 18:00–24:00 + 00:00–03:00).
  out.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const s of out) {
    const last = merged[merged.length - 1];
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
    else merged.push([...s]);
  }
  return merged;
}

/** Open status at `now`, or null when the place has no structured hours. */
export function openStatus(
  weekly: HoursRow[],
  exceptions: HoursExceptionRow[],
  now: Date = new Date(),
  tz = PLACE_TZ,
): OpenStatus | null {
  if (weekly.length === 0 && exceptions.length === 0) return null;
  const { date, minute } = localParts(now, tz);
  const segs = segments(date, weekly, exceptions);
  const at = (abs: number) => toInstant(addDays(date, Math.floor(abs / DAY)), ((abs % DAY) + DAY) % DAY, tz).toISOString();

  const current = segs.find(([s, e]) => s <= minute && minute < e);
  if (current) {
    // Ends at the window edge (8 days out) = effectively always open.
    return current[1] >= 8 * DAY ? { openNow: true } : { openNow: true, closesAt: at(current[1]) };
  }
  const next = segs.find(([s]) => s > minute);
  return next ? { openNow: false, opensAt: at(next[0]) } : { openNow: false };
}

/**
 * Apply an owner's temporary override (valid until `until`) to the computed
 * status. No override, or one that has expired, leaves `computed` unchanged.
 */
export function applyOverride(
  computed: OpenStatus | null,
  override: 'OPEN' | 'CLOSED' | null | undefined,
  until: Date | null | undefined,
  weekly: HoursRow[],
  exceptions: HoursExceptionRow[],
  now: Date = new Date(),
): OpenStatus | null {
  if (!override || !until || until.getTime() <= now.getTime()) return computed;
  if (override === 'OPEN') return { openNow: true, closesAt: until.toISOString() };
  // CLOSED: reopens at `until` if the regular schedule is open then, else at its next opening.
  const after = openStatus(weekly, exceptions, until);
  if (after?.openNow) return { openNow: false, opensAt: until.toISOString() };
  return after?.opensAt ? { openNow: false, opensAt: after.opensAt } : { openNow: false };
}
