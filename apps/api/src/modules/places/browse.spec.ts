import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { browsePlaces, isAlwaysOpen } from './browse';
import { haversineKm } from './places.service';
import { BrowseQueryDto, QaQueryDto } from './dto/public-query.dto';

const place = (name: string, openNow: boolean | null, rating: number, lat = 30.73, lng = 31.8) => ({
  name,
  lat,
  lng,
  rating,
  openStatus: openNow === null ? null : { openNow },
});
const run = (items: ReturnType<typeof place>[], o: Partial<Parameters<typeof browsePlaces>[1]> = {}) =>
  browsePlaces(items, { page: 1, pageSize: 20, distanceKm: haversineKm, ...o });

describe('browsePlaces', () => {
  it('puts open first, then closed, then unknown last', () => {
    const res = run([place('U', null, 5), place('C', false, 5), place('O', true, 1)]);
    expect(res.items.map((p) => p.name)).toEqual(['O', 'C', 'U']);
  });

  it('sorts by rating (desc) then name without a location, and adds no distanceKm', () => {
    const res = run([place('B', true, 4), place('A', true, 4), place('Z', true, 4.9)]);
    expect(res.items.map((p) => p.name)).toEqual(['Z', 'A', 'B']);
    expect(res.usedLocation).toBe(false);
    expect(res.items[0]).not.toHaveProperty('distanceKm');
  });

  it('sorts by distance within the open group when the location is used', () => {
    const user = { lat: 30.73, lng: 31.8 };
    const res = run(
      [place('Far', true, 5, 30.76, 31.8), place('Near', true, 1, 30.731, 31.8), place('ClosedNear', false, 5, 30.73, 31.8)],
      { user },
    );
    expect(res.items.map((p) => p.name)).toEqual(['Near', 'Far', 'ClosedNear']);
    expect(res.usedLocation).toBe(true);
    expect((res.items[0] as unknown as { distanceKm: number }).distanceKm).toBe(0.1);
  });

  it('openNow keeps only places that are open, dropping unknown', () => {
    const res = run([place('O', true, 1), place('C', false, 1), place('U', null, 1)], { openNow: true });
    expect(res.items.map((p) => p.name)).toEqual(['O']);
    expect(res.total).toBe(1);
  });

  it('paginates and reports hasMore', () => {
    const all = ['a', 'b', 'c', 'd', 'e'].map((n) => place(n, true, 4));
    const p1 = run(all, { page: 1, pageSize: 2 });
    const p3 = run(all, { page: 3, pageSize: 2 });
    expect(p1.items.map((p) => p.name)).toEqual(['a', 'b']);
    expect(p1).toMatchObject({ total: 5, hasMore: true });
    expect(p3.items.map((p) => p.name)).toEqual(['e']);
    expect(p3.hasMore).toBe(false);
  });
});

describe('isAlwaysOpen', () => {
  const full = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opensMin: 0, closesMin: 1440 }));
  it('is true for seven 0 to 1440 rows only', () => {
    expect(isAlwaysOpen(full)).toBe(true);
    expect(isAlwaysOpen(full.slice(1))).toBe(false);
    expect(isAlwaysOpen([...full.slice(1), { weekday: 6, opensMin: 0, closesMin: 1440 }])).toBe(false);
    expect(isAlwaysOpen(full.map((r) => ({ ...r, closesMin: 1320 })))).toBe(false);
  });
});

describe('BrowseQueryDto / QaQueryDto validation', () => {
  const check = (cls: new () => object, plain: object) => validate(plainToInstance(cls, plain));

  it('parses "false" and "true" as real booleans', async () => {
    const dto = plainToInstance(BrowseQueryDto, { openNow: 'false', delivery: 'true', open24h: 'false' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toMatchObject({ openNow: false, delivery: true, open24h: false, page: 1, pageSize: 20 });
  });

  it('rejects a non-boolean flag', async () => {
    expect(await check(BrowseQueryDto, { openNow: 'maybe' })).not.toHaveLength(0);
  });

  it('rejects lat without lng and vice versa, accepts both', async () => {
    expect(await check(BrowseQueryDto, { lat: '30.7' })).not.toHaveLength(0);
    expect(await check(BrowseQueryDto, { lng: '31.8' })).not.toHaveLength(0);
    expect(await check(BrowseQueryDto, { lat: '30.7', lng: '31.8' })).toHaveLength(0);
  });

  it('rejects pageSize 500 and a bad type, trims q', async () => {
    expect(await check(BrowseQueryDto, { pageSize: '500' })).not.toHaveLength(0);
    expect(await check(BrowseQueryDto, { type: 'SPACESHIP' })).not.toHaveLength(0);
    const dto = plainToInstance(BrowseQueryDto, { q: '  ص  ' });
    expect(dto.q).toBe('ص');
    expect(await check(BrowseQueryDto, { q: 'x'.repeat(61) })).not.toHaveLength(0);
  });

  it('QA rejects an unknown issue and allows pageSize up to 100', async () => {
    expect(await check(QaQueryDto, { issue: 'bogus' })).not.toHaveLength(0);
    expect(await check(QaQueryDto, {})).not.toHaveLength(0);
    expect(await check(QaQueryDto, { issue: 'stale', pageSize: '100' })).toHaveLength(0);
    expect(await check(QaQueryDto, { issue: 'stale', pageSize: '101' })).not.toHaveLength(0);
  });
});
