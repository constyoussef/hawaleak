import { localParts, openStatus, toInstant, type HoursRow } from './hours';

/** Every day of the week with the same interval. */
const daily = (opensMin: number, closesMin: number): HoursRow[] =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opensMin, closesMin }));
const h = (hh: number, mm = 0) => hh * 60 + mm;
/** An instant given as Cairo local time. */
const cairo = (y: number, m: number, d: number, hh: number, mm = 0) => toInstant({ y, m, d }, h(hh, mm));

describe('openStatus', () => {
  it('returns null when the place has no structured hours', () => {
    expect(openStatus([], [], new Date())).toBeNull();
  });

  it('is open inside a normal interval and reports closing time', () => {
    const s = openStatus(daily(h(9), h(22)), [], cairo(2026, 10, 7, 12));
    expect(s).toEqual({ openNow: true, closesAt: cairo(2026, 10, 7, 22).toISOString() });
  });

  it('is closed before opening and reports the next opening', () => {
    const s = openStatus(daily(h(9), h(22)), [], cairo(2026, 10, 7, 7, 30));
    expect(s).toEqual({ openNow: false, opensAt: cairo(2026, 10, 7, 9).toISOString() });
  });

  it('handles closing after midnight (open at 1 a.m. thanks to yesterday)', () => {
    const s = openStatus(daily(h(18), h(3)), [], cairo(2026, 10, 7, 1));
    expect(s).toEqual({ openNow: true, closesAt: cairo(2026, 10, 7, 3).toISOString() });
  });

  it('merges consecutive full days into "always open" (no closesAt)', () => {
    expect(openStatus(daily(0, 1440), [], cairo(2026, 10, 7, 4))).toEqual({ openNow: true });
  });

  it('respects a weekly closing day', () => {
    // 2026-10-09 is a Friday (weekday 5): closed Fridays.
    const weekly = daily(h(9), h(17)).filter((r) => r.weekday !== 5);
    const s = openStatus(weekly, [], cairo(2026, 10, 9, 12));
    expect(s).toEqual({ openNow: false, opensAt: cairo(2026, 10, 10, 9).toISOString() });
  });

  it('lets an exception override the weekly hours (Ramadan evening hours)', () => {
    const ramadan = {
      startsOn: new Date('2027-02-08T00:00:00Z'),
      endsOn: new Date('2027-03-09T00:00:00Z'),
      closed: false,
      opensMin: h(20),
      closesMin: h(2),
    };
    const noon = cairo(2027, 2, 15, 12);
    expect(openStatus(daily(h(9), h(17)), [ramadan], noon)?.openNow).toBe(false);
    expect(openStatus(daily(h(9), h(17)), [ramadan], cairo(2027, 2, 15, 23))).toEqual({
      openNow: true,
      closesAt: cairo(2027, 2, 16, 2).toISOString(),
    });
  });

  it('treats a closed exception as closed all day', () => {
    const holiday = { startsOn: new Date('2026-10-06T00:00:00Z'), endsOn: new Date('2026-10-06T00:00:00Z'), closed: true, opensMin: null, closesMin: null };
    expect(openStatus(daily(h(9), h(22)), [holiday], cairo(2026, 10, 6, 12))?.openNow).toBe(false);
  });

  it('uses Cairo local time across the DST change (no fixed offset)', () => {
    // Same 10:00 local opening in winter (UTC+2) and summer (UTC+3).
    const winter = openStatus(daily(h(10), h(11)), [], cairo(2026, 1, 15, 10, 30))!;
    const summer = openStatus(daily(h(10), h(11)), [], cairo(2026, 7, 15, 10, 30))!;
    expect(winter.openNow && summer.openNow).toBe(true);
    expect(localParts(new Date(winter.closesAt!)).minute).toBe(h(11));
    expect(localParts(new Date(summer.closesAt!)).minute).toBe(h(11));
    expect(new Date(winter.closesAt!).getUTCHours()).not.toBe(new Date(summer.closesAt!).getUTCHours());
  });
});
