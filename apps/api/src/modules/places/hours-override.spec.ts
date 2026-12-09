import { applyOverride, HoursRow, OpenStatus } from './hours';
import { withOpenStatus } from './place-response';

// Cairo is UTC+2 in January. 2027-01-04 is a Monday (weekday 1).
const weekly: HoursRow[] = [1, 2, 3].map((weekday) => ({ weekday, opensMin: 9 * 60, closesMin: 17 * 60 }));
const at = (iso: string) => new Date(iso);
const now = at('2027-01-04T08:00:00Z'); // 10:00 Cairo, Monday: open
const computed: OpenStatus = { openNow: true, closesAt: '2027-01-04T15:00:00.000Z' };

describe('applyOverride', () => {
  it('leaves the computed status without an override', () => {
    expect(applyOverride(computed, null, null, weekly, [], now)).toBe(computed);
    expect(applyOverride(computed, 'CLOSED', null, weekly, [], now)).toBe(computed);
  });

  it('ignores an expired override', () => {
    expect(applyOverride(computed, 'CLOSED', at('2027-01-04T07:00:00Z'), weekly, [], now)).toBe(computed);
    expect(applyOverride(computed, 'CLOSED', now, weekly, [], now)).toBe(computed);
  });

  it('OPEN: open until the override ends', () => {
    const until = at('2027-01-04T20:00:00Z');
    expect(applyOverride(null, 'OPEN', until, [], [], now)).toEqual({
      openNow: true,
      closesAt: until.toISOString(),
    });
  });

  it('CLOSED: reopens at until when the schedule is open then', () => {
    const until = at('2027-01-04T10:00:00Z'); // 12:00 Cairo, in hours
    expect(applyOverride(computed, 'CLOSED', until, weekly, [], now)).toEqual({
      openNow: false,
      opensAt: until.toISOString(),
    });
  });

  it('CLOSED: reopens at the next regular opening when closed at until', () => {
    const until = at('2027-01-04T18:00:00Z'); // 20:00 Cairo, after close
    expect(applyOverride(computed, 'CLOSED', until, weekly, [], now)).toEqual({
      openNow: false,
      opensAt: '2027-01-05T07:00:00.000Z', // Tue 09:00 Cairo
    });
  });

  it('CLOSED: omits opensAt when there are no hours', () => {
    expect(applyOverride(null, 'CLOSED', at('2027-01-04T18:00:00Z'), [], [], now)).toEqual({ openNow: false });
  });
});

describe('withOpenStatus with an override', () => {
  it('reflects an active CLOSED override and strips the override fields', () => {
    const until = new Date(Date.now() + 3_600_000);
    const out = withOpenStatus({
      id: 'p1',
      hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opensMin: 0, closesMin: 1440 })),
      hoursExceptions: [],
      statusOverride: 'CLOSED' as const,
      overrideUntil: until,
    });
    expect(out.openStatus?.openNow).toBe(false);
    expect(out).not.toHaveProperty('statusOverride');
    expect(out).not.toHaveProperty('overrideUntil');
  });

  it('is unchanged without an override', () => {
    const out = withOpenStatus({
      hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opensMin: 0, closesMin: 1440 })),
      hoursExceptions: [],
    });
    expect(out.openStatus?.openNow).toBe(true);
  });
});
