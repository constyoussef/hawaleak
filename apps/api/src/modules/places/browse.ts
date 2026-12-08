import { HoursRow } from './hours';
import type { OpenStatus } from './hours';
import { matchTier, type SearchMatch } from './search';

/** Minimum shape browse needs; real rows come from `withOpenStatus`. */
export interface BrowseCandidate {
  name: string;
  lat: number;
  lng: number;
  rating: number;
  openStatus: OpenStatus | null;
  /** Set when browsing with a search query: how the place matched. */
  match?: SearchMatch;
}

export interface BrowseOptions {
  openNow?: boolean;
  /** The user's point, only when it is usable (inside the area margin). */
  user?: { lat: number; lng: number } | null;
  page: number;
  pageSize: number;
  distanceKm: (lat1: number, lng1: number, lat2: number, lng2: number) => number;
}

/** True when the weekly rows cover every day around the clock (7 rows of 0 → 1440). */
export function isAlwaysOpen(hours: HoursRow[]): boolean {
  if (hours.length !== 7) return false;
  const days = new Set(hours.map((h) => h.weekday));
  return days.size === 7 && hours.every((h) => h.opensMin === 0 && h.closesMin === 1440);
}

const openRank = (p: BrowseCandidate) => (p.openStatus === null ? 2 : p.openStatus.openNow ? 0 : 1);
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Filter by openNow, sort (search match strength when present; then open
 * first; nearest when the user's location is used, else best rated; then
 * name) and paginate. Pure: no I/O.
 */
export function browsePlaces<T extends BrowseCandidate>(candidates: T[], opts: BrowseOptions) {
  const { user, page, pageSize } = opts;
  const usedLocation = !!user;
  let rows = candidates.map((p) => ({
    place: p,
    km: user ? opts.distanceKm(user.lat, user.lng, p.lat, p.lng) : 0,
  }));
  if (opts.openNow) rows = rows.filter((r) => r.place.openStatus?.openNow === true);

  rows.sort((a, b) => {
    // Search results: stronger matches first (name, then category, offering, district).
    if (a.place.match && b.place.match) {
      const byMatch = matchTier(a.place.match) - matchTier(b.place.match);
      if (byMatch) return byMatch;
    }
    const byOpen = openRank(a.place) - openRank(b.place);
    if (byOpen) return byOpen;
    const byRank = usedLocation ? a.km - b.km : b.place.rating - a.place.rating;
    if (byRank) return byRank;
    return a.place.name.localeCompare(b.place.name);
  });

  const start = (page - 1) * pageSize;
  const items = rows.slice(start, start + pageSize).map((r) =>
    usedLocation ? { ...r.place, distanceKm: round1(r.km) } : r.place,
  );
  return {
    items,
    total: rows.length,
    page,
    pageSize,
    hasMore: start + items.length < rows.length,
    usedLocation,
  };
}
