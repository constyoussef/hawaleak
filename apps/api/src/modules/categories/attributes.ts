import { BadRequestException } from '@nestjs/common';
import type { PlaceType } from '@prisma/client';
import { LEGACY_ATTRIBUTES, type LegacyAttribute } from './legacy-attributes';

/**
 * Category attributes (M1.2, ADR-026): validation against a category's
 * definitions, and the mapping to the six legacy categories' former
 * type-specific columns. Pure: no I/O.
 */

export type AttributeKind = 'BOOL' | 'CHOICE' | 'MULTI_CHOICE' | 'NUMBER' | 'TEXT';
export type AttributeValue = boolean | string | number | string[];
export type Attributes = Record<string, AttributeValue>;

export interface AttributeOption {
  value: string;
  labelAr: string;
  labelEn: string;
  keywords?: string[];
}

/** What validation needs from an AttributeDefinition row. */
export interface AttributeDef {
  key: string;
  type: AttributeKind;
  active: boolean;
  options: unknown;
}

export const TEXT_MAX = 200;
export const NUMBER_MAX = 1e6;

export function optionsOf(def: { options: unknown }): AttributeOption[] {
  return Array.isArray(def.options) ? (def.options as AttributeOption[]) : [];
}

/**
 * Check `input` against the category's **active** definitions and return
 * the cleaned values. `null` (or '' / []) removes a key. Unknown or
 * inactive keys are rejected, so clients can't store fields nobody sees.
 */
export function validateAttributes(defs: AttributeDef[], input: unknown): Record<string, AttributeValue | null> {
  if (input === undefined) return {};
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('attributes must be an object');
  }
  const byKey = new Map(defs.filter((d) => d.active).map((d) => [d.key, d]));
  const out: Record<string, AttributeValue | null> = {};
  for (const [key, raw] of Object.entries(input as Record<string, unknown>)) {
    const def = byKey.get(key);
    if (!def) throw new BadRequestException(`Unknown attribute "${key}" for this category`);
    if (raw === null || raw === '' || (Array.isArray(raw) && raw.length === 0)) {
      out[key] = null;
      continue;
    }
    out[key] = validateValue(def, raw);
  }
  return out;
}

function validateValue(def: AttributeDef, raw: unknown): AttributeValue {
  const fail = (why: string): never => {
    throw new BadRequestException(`Attribute "${def.key}" ${why}`);
  };
  switch (def.type) {
    case 'BOOL':
      return typeof raw === 'boolean' ? raw : fail('must be true or false');
    case 'NUMBER':
      return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= NUMBER_MAX
        ? raw
        : fail(`must be a number from 0 to ${NUMBER_MAX}`);
    case 'TEXT': {
      if (typeof raw !== 'string') return fail('must be text');
      const text = raw.trim();
      return text.length <= TEXT_MAX ? text : fail(`must be at most ${TEXT_MAX} characters`);
    }
    case 'CHOICE': {
      const allowed = new Set(optionsOf(def).map((o) => o.value));
      return typeof raw === 'string' && allowed.has(raw) ? raw : fail('must be one of its options');
    }
    case 'MULTI_CHOICE': {
      const allowed = new Set(optionsOf(def).map((o) => o.value));
      if (!Array.isArray(raw) || !raw.every((v) => typeof v === 'string' && allowed.has(v))) {
        return fail('must be a list of its options');
      }
      return [...new Set(raw as string[])];
    }
  }
}

/** Apply validated changes (null removes) on top of the stored attributes. */
export function mergeAttributes(current: Attributes, changes: Record<string, AttributeValue | null>): Attributes {
  const next: Attributes = { ...current };
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete next[key];
    else next[key] = value;
  }
  return next;
}

/** Keep only keys the (new) category defines: used when a place changes category. */
export function keepDefined(attributes: Attributes, defs: { key: string }[]): Attributes {
  const keys = new Set(defs.map((d) => d.key));
  return Object.fromEntries(Object.entries(attributes).filter(([k]) => keys.has(k)));
}

export function asAttributes(value: unknown): Attributes {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Attributes) : {};
}

// --- Legacy columns (compat until they are dropped after M3) ---------------

const legacyFor = (type: PlaceType | null | undefined): LegacyAttribute[] =>
  type ? (LEGACY_ATTRIBUTES[type] ?? []) : [];

/** Every legacy type-specific column name, for stripping them from request bodies. */
export const LEGACY_COLUMNS: ReadonlySet<string> = new Set(
  Object.values(LEGACY_ATTRIBUTES).flatMap((list) => list.map((a) => a.column)),
);

/**
 * Old clients send type-specific columns (`cuisineType: 'إيطالي'`,
 * `services: 'حلاقة,كيراتين'`). Turn the ones this type knows into
 * attribute changes; stored values that aren't options pass through as-is
 * (they are shown raw to staff, like migrated data).
 */
export function attributesFromLegacy(
  type: PlaceType | null | undefined,
  body: Record<string, unknown>,
): Record<string, AttributeValue | null> {
  const out: Record<string, AttributeValue | null> = {};
  for (const a of legacyFor(type)) {
    if (!(a.column in body)) continue;
    const raw = body[a.column];
    if (raw === undefined) continue;
    out[a.key] = legacyToValue(a, raw);
  }
  return out;
}

function legacyToValue(a: LegacyAttribute, raw: unknown): AttributeValue | null {
  if (raw === null) return null;
  const toOption = (stored: string) => {
    const hit = Object.entries(a.legacy ?? {}).find(([, s]) => s === stored);
    return hit ? hit[0] : stored;
  };
  switch (a.type) {
    case 'BOOL':
      return typeof raw === 'boolean' ? raw : null;
    case 'TEXT': {
      const text = String(raw).trim();
      return text ? text : null;
    }
    case 'CHOICE': {
      const text = String(raw).trim();
      return text ? toOption(text) : null;
    }
    case 'MULTI_CHOICE': {
      const parts = String(raw)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map(toOption);
      return parts.length ? [...new Set(parts)] : null;
    }
  }
}

/**
 * The legacy column values implied by a legacy-category place's attributes,
 * written alongside them so responses keep the fields installed apps read.
 * Every column of the type is set (absent BOOL → false, absent text → null)
 * so a removed attribute clears its column too.
 */
export function legacyColumnsFrom(type: PlaceType | null | undefined, attributes: Attributes): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const a of legacyFor(type)) {
    const v = attributes[a.key];
    const toStored = (value: string) => a.legacy?.[value] ?? value;
    switch (a.type) {
      case 'BOOL':
        // acceptsWalkIn's column default is true; absence means "not recorded".
        out[a.column] = typeof v === 'boolean' ? v : a.column === 'acceptsWalkIn';
        break;
      case 'TEXT':
        out[a.column] = typeof v === 'string' ? v : null;
        break;
      case 'CHOICE':
        out[a.column] = typeof v === 'string' ? toStored(v) : null;
        break;
      case 'MULTI_CHOICE':
        out[a.column] = Array.isArray(v) && v.length ? v.map(toStored).join(',') : null;
        break;
    }
  }
  return out;
}
