import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BadRequestException } from '@nestjs/common';
import { PlaceType } from '@prisma/client';
import {
  LEGACY_COLUMNS,
  attributesFromLegacy,
  keepDefined,
  legacyColumnsFrom,
  mergeAttributes,
  validateAttributes,
  type AttributeDef,
} from './attributes';
import { LEGACY_ATTRIBUTES, LEGACY_CATEGORY_IDS } from './legacy-attributes';

const defs: AttributeDef[] = [
  { key: 'wifi', type: 'BOOL', active: true, options: [] },
  { key: 'chairs', type: 'NUMBER', active: true, options: [] },
  { key: 'note', type: 'TEXT', active: true, options: [] },
  { key: 'kind', type: 'CHOICE', active: true, options: [{ value: 'a' }, { value: 'b' }] },
  { key: 'tags', type: 'MULTI_CHOICE', active: true, options: [{ value: 'x' }, { value: 'y' }] },
  { key: 'old', type: 'TEXT', active: false, options: [] },
];

describe('validateAttributes', () => {
  it('accepts a valid value of every type', () => {
    expect(
      validateAttributes(defs, { wifi: false, chairs: 3, note: '  hi ', kind: 'b', tags: ['x', 'y', 'x'] }),
    ).toEqual({ wifi: false, chairs: 3, note: 'hi', kind: 'b', tags: ['x', 'y'] });
  });

  it('treats null, empty text and empty lists as removals', () => {
    expect(validateAttributes(defs, { note: '', tags: [], kind: null })).toEqual({ note: null, tags: null, kind: null });
  });

  it('returns nothing for undefined input', () => {
    expect(validateAttributes(defs, undefined)).toEqual({});
  });

  it.each([
    ['not an object', ['a']],
    ['unknown key', { nope: true }],
    ['inactive key', { old: 'x' }],
    ['BOOL as text', { wifi: 'true' }],
    ['negative NUMBER', { chairs: -1 }],
    ['NUMBER too large', { chairs: 1e7 }],
    ['NUMBER not finite', { chairs: Number.NaN }],
    ['TEXT too long', { note: 'x'.repeat(201) }],
    ['CHOICE not an option', { kind: 'c' }],
    ['MULTI_CHOICE with a non-option', { tags: ['x', 'z'] }],
    ['MULTI_CHOICE not a list', { tags: 'x' }],
  ])('rejects %s', (_, input) => {
    expect(() => validateAttributes(defs, input)).toThrow(BadRequestException);
  });
});

describe('mergeAttributes / keepDefined', () => {
  it('applies changes and removes null keys', () => {
    expect(mergeAttributes({ a: 1, b: true }, { a: null, c: 'x' })).toEqual({ b: true, c: 'x' });
  });

  it('keeps only keys the new category defines', () => {
    expect(keepDefined({ a: 1, b: true }, [{ key: 'b' }])).toEqual({ b: true });
  });
});

describe('legacy columns (compat)', () => {
  it('maps stored legacy values to option values, passing unknown ones through', () => {
    expect(
      attributesFromLegacy(PlaceType.RESTAURANT, { cuisineType: 'إيطالي', avgMealPrice: 'شي تاني', hasTableReservation: true }),
    ).toEqual({ cuisine: 'italian', mealPrice: 'شي تاني', tableReservation: true });
  });

  it('splits multi-choice strings and drops blanks', () => {
    expect(attributesFromLegacy(PlaceType.BARBERSHOP, { services: 'حلاقة, كيراتين,,ليزر' })).toEqual({
      services: ['haircut', 'keratin', 'ليزر'],
    });
  });

  it('turns blank and null legacy values into removals and ignores other types\' columns', () => {
    expect(attributesFromLegacy(PlaceType.PHARMACY, { pharmacistName: '  ', insuranceTypes: null, cuisineType: 'مصري' })).toEqual({
      pharmacistName: null,
      insuranceTypes: null,
    });
  });

  it('has nothing for a category without a legacy type', () => {
    expect(attributesFromLegacy(null, { cuisineType: 'مصري' })).toEqual({});
    expect(legacyColumnsFrom(null, { cuisine: 'egyptian' })).toEqual({});
  });

  it('writes every column of the type back from attributes', () => {
    expect(legacyColumnsFrom(PlaceType.BARBERSHOP, { services: ['haircut', 'ليزر'], barbershopType: 'men' })).toEqual({
      barbershopType: 'رجالي',
      chairCount: null,
      services: 'حلاقة,ليزر',
      hasBooking: false,
      acceptsWalkIn: true, // column default: absence means "not recorded"
      avgWaitTime: null,
      priceRange: null,
    });
  });

  it.each(Object.values(PlaceType))('%s: legacy body -> attributes -> columns round-trips', (type) => {
    const body: Record<string, unknown> = {};
    for (const a of LEGACY_ATTRIBUTES[type]) {
      const stored = Object.values(a.legacy ?? {});
      if (a.type === 'BOOL') body[a.column] = true;
      else if (a.type === 'TEXT') body[a.column] = `t-${a.key}`;
      else if (a.type === 'CHOICE') body[a.column] = stored[0];
      else body[a.column] = stored.slice(0, 2).join(',');
    }
    const attrs = mergeAttributes({}, attributesFromLegacy(type, body));
    expect(legacyColumnsFrom(type, attrs)).toEqual(body);
  });

  it('LEGACY_COLUMNS covers every mapped column', () => {
    for (const list of Object.values(LEGACY_ATTRIBUTES)) for (const a of list) expect(LEGACY_COLUMNS.has(a.column)).toBe(true);
    expect(LEGACY_COLUMNS.has('hasDelivery')).toBe(false); // stays a shared Place column
    expect(LEGACY_COLUMNS.has('isOpen24Hours')).toBe(false);
  });
});

describe('legacy-attributes.ts matches the migration', () => {
  const sql = readFileSync(
    join(__dirname, '../../../prisma/migrations/20261209120000_categories_as_data/migration.sql'),
    'utf8',
  );

  it.each(Object.values(PlaceType))('%s: category and every attribute definition are created', (type) => {
    const id = LEGACY_CATEGORY_IDS[type];
    expect(sql).toContain(`'${id}'`);
    expect(sql).toMatch(new RegExp(`'${id}'[^\\n]*'${type}'\\) ON CONFLICT DO NOTHING;`));
    for (const a of LEGACY_ATTRIBUTES[type]) {
      expect(sql).toContain(`'attr_${id.replace('cat_', '')}_${a.key}', '${id}', '${a.key}', '${a.type}'`);
      expect(sql).toContain(`p."${a.column}"`);
      for (const [value, stored] of Object.entries(a.legacy ?? {})) {
        expect(sql).toContain(`WHEN '${stored.replace(/'/g, "''")}' THEN '${value}'`);
      }
    }
  });
});
