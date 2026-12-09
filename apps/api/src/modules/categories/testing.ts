import { BadRequestException } from '@nestjs/common';
import { PlaceType } from '@prisma/client';
import type { CategoryWithAttributes } from './categories.service';
import { LEGACY_ATTRIBUTES, LEGACY_CATEGORY_IDS } from './legacy-attributes';

/**
 * Test-only: the six built-in categories as the M1.2 migration creates them
 * (ids, slugs, legacy types, attribute keys and types). Option labels are the
 * legacy stored values; keywords are empty unless a test adds them.
 */
export function builtInCategories(): CategoryWithAttributes[] {
  const now = new Date(0);
  return (Object.keys(LEGACY_CATEGORY_IDS) as PlaceType[]).map((type, i) => {
    const id = LEGACY_CATEGORY_IDS[type];
    const slug = id.replace(/^cat_/, '');
    return {
      id,
      slug,
      nameAr: slug,
      nameEn: slug,
      pluralAr: slug,
      pluralEn: slug,
      icon: 'storefront',
      colorKey: 'teal',
      sort: i + 1,
      active: true,
      supportsDoctors: type === PlaceType.CLINIC,
      keywords: [],
      legacyType: type,
      createdAt: now,
      updatedAt: now,
      attributes: LEGACY_ATTRIBUTES[type].map((a, j) => ({
        id: `attr_${slug}_${a.key}`,
        categoryId: id,
        key: a.key,
        type: a.type,
        labelAr: a.key,
        labelEn: a.key,
        options: Object.entries(a.legacy ?? {}).map(([value, stored]) => ({
          value,
          labelAr: stored,
          labelEn: value,
          keywords: [],
        })),
        unit: null,
        filterable: a.type !== 'TEXT',
        showOnCard: false,
        sort: j + 1,
        active: true,
        createdAt: now,
        updatedAt: now,
      })),
    };
  });
}

/** A CategoriesService stand-in over `rows` (default: the built-ins). */
export function fakeCategoriesService(rows: CategoryWithAttributes[] = builtInCategories()) {
  return {
    all: jest.fn(async () => rows),
    byId: jest.fn(async (id: string) => {
      const found = rows.find((c) => c.id === id);
      if (!found) throw new BadRequestException('Unknown category');
      return found;
    }),
    bySlug: jest.fn(async (slug: string) => rows.find((c) => c.slug === slug) ?? null),
    byLegacyType: jest.fn(async (type: PlaceType) => rows.find((c) => c.legacyType === type) ?? null),
  };
}
