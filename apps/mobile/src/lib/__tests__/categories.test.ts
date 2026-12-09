import { readFileSync } from 'fs'
import { join } from 'path'
import { PlaceType, type AttributeDefinition, type Category } from '@hawaleak/types'
import {
  BUILTIN_CATEGORIES,
  UNKNOWN_CATEGORY,
  attributeChips,
  attributeFilterChips,
  findCategory,
  placeCategory,
  visibleCategories,
} from '../categories'
import { attributesPayload, attributesToDraft } from '../attributeForm'
import { migrateDraft } from '@/store/useQuickAddDraft'

const bakery: Category = {
  ...BUILTIN_CATEGORIES[0],
  id: 'cat_bakery',
  slug: 'bakery',
  nameAr: 'مخبز',
  pluralAr: 'مخابز',
  sort: 7,
  legacyType: null,
  attributes: [],
}

const defs: AttributeDefinition[] = [
  {
    key: 'bread', type: 'CHOICE', labelAr: 'نوع العيش', labelEn: 'Bread', unit: null, filterable: true, showOnCard: true, sort: 1,
    options: [
      { value: 'baladi', labelAr: 'بلدي', labelEn: 'Baladi', keywords: [] },
      { value: 'fino', labelAr: 'فينو', labelEn: 'Fino', keywords: [] },
    ],
  },
  { key: 'parking', type: 'BOOL', labelAr: 'جراج', labelEn: 'Parking', unit: null, options: [], filterable: true, showOnCard: false, sort: 2 },
  { key: 'ovens', type: 'NUMBER', labelAr: 'أفران', labelEn: 'Ovens', unit: 'فرن', options: [], filterable: false, showOnCard: false, sort: 3 },
  { key: 'owner', type: 'TEXT', labelAr: 'المالك', labelEn: 'Owner', unit: null, options: [], filterable: false, showOnCard: false, sort: 4 },
  {
    key: 'extras', type: 'MULTI_CHOICE', labelAr: 'إضافات', labelEn: 'Extras', unit: null, filterable: false, showOnCard: false, sort: 5,
    options: [{ value: 'cake', labelAr: 'كيك', labelEn: 'Cake', keywords: [] }],
  },
]

describe('placeCategory', () => {
  it('uses the category the API sent, else the legacy type, else a neutral one', () => {
    expect(placeCategory({ category: bakery, type: null }).slug).toBe('bakery')
    expect(placeCategory({ type: PlaceType.CLINIC }).slug).toBe('clinic')
    expect(placeCategory({ type: null })).toBe(UNKNOWN_CATEGORY)
  })
})

describe('findCategory', () => {
  const all = [...BUILTIN_CATEGORIES, bakery]
  it('finds by slug and by an old type link', () => {
    expect(findCategory(all, 'bakery')?.id).toBe('cat_bakery')
    expect(findCategory(all, 'PHARMACY')?.slug).toBe('pharmacy')
    expect(findCategory(all, 'nope')).toBeUndefined()
    expect(findCategory(all, undefined)).toBeUndefined()
  })
})

describe('visibleCategories', () => {
  const all = [bakery, ...BUILTIN_CATEGORIES]
  it('shows categories with places, in admin order', () => {
    const area = { categories: [{ slug: 'bakery', count: 2 }, { slug: 'cafe', count: 1 }, { slug: 'gym', count: 0 }] }
    expect(visibleCategories(all, area).map((c) => c.slug)).toEqual(['cafe', 'bakery'])
  })
  it('falls back to built-in type counts from an older API', () => {
    const area = { types: [{ type: PlaceType.GYM, count: 3 }, { type: PlaceType.CLINIC, count: 0 }] }
    expect(visibleCategories(all, area).map((c) => c.slug)).toEqual(['gym'])
  })
})

describe('attributeChips', () => {
  it('reads each field type and hides values that are not options', () => {
    const attrs = { bread: 'fino', parking: true, ovens: 3, owner: ' علي ', extras: ['cake', 'gone'] }
    expect(attributeChips(defs, attrs)).toEqual(['فينو', 'جراج', 'أفران: 3 فرن', 'المالك: علي', 'كيك'])
    expect(attributeChips(defs, { bread: 'قديم', parking: false })).toEqual([])
    expect(attributeChips(defs, attrs, { onlyCard: true })).toEqual(['فينو'])
  })
})

describe('attributeFilterChips', () => {
  it('one chip per yes/no field and per option, filterable fields only', () => {
    expect(attributeFilterChips(defs).map((c) => [c.key, c.value, c.label])).toEqual([
      ['bread', 'baladi', 'بلدي'],
      ['bread', 'fino', 'فينو'],
      ['parking', 'true', 'جراج'],
    ])
  })
})

describe('attributesPayload', () => {
  it('a new place sends only set fields; numbers accept Arabic digits', () => {
    expect(attributesPayload(defs, {}, { bread: 'fino', parking: false, ovens: '٣', owner: '  ' })).toEqual({ bread: 'fino', ovens: 3 })
  })
  it('an edit sends changes only, null to clear, and leaves old values alone', () => {
    const saved = { bread: 'قديم', parking: true, ovens: 2 }
    const draft = { ...attributesToDraft(saved), parking: false, ovens: '' }
    expect(attributesPayload(defs, saved, draft)).toEqual({ parking: false, ovens: null })
  })
})

describe('migrateDraft', () => {
  it('carries an old type draft over to category and fields', () => {
    const draft = migrateDraft({
      type: PlaceType.RESTAURANT,
      cuisineType: 'إيطالي',
      hasBloodPressure: true,
      nameAr: 'مطعم',
      name: '',
      phone: '',
      whatsappSameAsPhone: true,
      whatsapp: '',
      hours: { mode: 'always' } as never,
      hasDelivery: true,
      offerings: '',
    })
    expect(draft.categoryId).toBe('cat_restaurant')
    expect(draft.attributes).toEqual({ cuisine: 'italian', bloodPressure: true })
    expect(draft.hasDelivery).toBe(true)
    expect('type' in draft).toBe(false)
  })
})

describe('BUILTIN_CATEGORIES', () => {
  it('still matches the categories migration (regenerate if this fails)', () => {
    const sql = readFileSync(
      join(__dirname, '../../../../api/prisma/migrations/20261209120000_categories_as_data/migration.sql'),
      'utf8',
    )
    for (const c of BUILTIN_CATEGORIES) {
      expect(sql).toContain(`VALUES ('${c.id}', '${c.slug}', '${c.nameAr}', '${c.nameEn}', '${c.pluralAr}', '${c.pluralEn}', '${c.icon}', '${c.colorKey}', ${c.sort}, ${c.supportsDoctors}`)
      for (const a of c.attributes) {
        expect(sql).toContain(`'${c.id}', '${a.key}', '${a.type}', '${a.labelAr.replace(/'/g, "''")}'`)
      }
    }
    const active = sql.match(/INSERT INTO "AttributeDefinition"[^\n]*, true\) ON CONFLICT/g) ?? []
    expect(BUILTIN_CATEGORIES.flatMap((c) => c.attributes)).toHaveLength(active.length)
  })
})
