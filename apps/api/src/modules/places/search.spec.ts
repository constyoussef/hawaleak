import {
  attributeWords,
  categoryWords,
  matchPlace,
  nameSimilarity,
  normalizeText,
  queryWordsOf,
  SEARCH_FILLER_WORDS,
  similarity,
  tokenize,
  type SearchableCategory,
  type SearchablePlace,
} from './search';

// Fixtures mirror the M1.2 migration's built-in categories.
const PHARMACY: SearchableCategory = {
  slug: 'pharmacy',
  nameAr: 'صيدلية',
  nameEn: 'Pharmacy',
  pluralAr: 'صيدليات',
  pluralEn: 'Pharmacies',
  keywords: ['اجزخانة', 'دوا', 'drugstore'],
};
const CLINIC: SearchableCategory = {
  slug: 'clinic',
  nameAr: 'عيادة',
  nameEn: 'Clinic',
  pluralAr: 'عيادات',
  pluralEn: 'Clinics',
  keywords: ['دكتور', 'طبيب'],
};
const RESTAURANT: SearchableCategory = {
  slug: 'restaurant',
  nameAr: 'مطعم',
  nameEn: 'Restaurant',
  pluralAr: 'مطاعم',
  pluralEn: 'Restaurants',
  keywords: ['اكل', 'food'],
};
const CUISINE = {
  key: 'cuisine',
  type: 'CHOICE',
  active: true,
  options: [
    { value: 'italian', labelAr: 'إيطالي', labelEn: 'Italian', keywords: ['بيتزا', 'باستا', 'pizza'] },
    { value: 'grills', labelAr: 'مشويات', labelEn: 'Grills', keywords: ['كباب', 'كفتة'] },
  ],
};

const place = (o: Partial<SearchablePlace> = {}, category = RESTAURANT): SearchablePlace => ({
  name: 'x',
  nameAr: null,
  district: null,
  offerings: null,
  menuItems: [],
  categoryWords: categoryWords(category),
  attributeWords: [],
  ...o,
});
const cuisine = (value: string) => attributeWords([CUISINE], { cuisine: value });

describe('normalizeText', () => {
  it('unifies Arabic letter forms', () => {
    expect(normalizeText('أحمد إسلام آمال')).toBe('احمد اسلام امال');
    expect(normalizeText('صيدلية')).toBe('صيدليه');
    expect(normalizeText('مستشفى')).toBe('مستشفي');
    expect(normalizeText('مؤمن شاطئ')).toBe('مومن شاطي');
  });

  it('strips diacritics and tatweel, maps Arabic digits, lowercases', () => {
    expect(normalizeText('مَطْعَم')).toBe('مطعم');
    expect(normalizeText('كـــشري')).toBe('كشري');
    expect(normalizeText('٢٤ ساعة')).toBe('24 ساعه');
    expect(normalizeText('Pizza-KING!')).toBe('pizza king');
  });
});

describe('tokenize', () => {
  it('drops the definite article from longer words only', () => {
    expect(tokenize('الصيدلية')).toEqual(['صيدليه']);
    expect(tokenize('الفول')).toEqual(['فول']);
    expect(tokenize('الف')).toEqual(['الف']);
  });
});

describe('similarity', () => {
  it('is 1 for equal words and low for unrelated ones', () => {
    expect(similarity('صيدليه', 'صيدليه')).toBe(1);
    expect(similarity('pizza', 'grill')).toBeLessThan(0.2);
  });

  it('tolerates a one-letter typo', () => {
    expect(similarity('pharmacy', 'pharmcy')).toBeGreaterThanOrEqual(0.4);
  });
});

describe('matchPlace', () => {
  it('name: Arabic forms and the article do not matter', () => {
    const p = place({ name: 'Al Nour Pharmacy', nameAr: 'صيدلية النور' }, PHARMACY);
    expect(matchPlace(p, 'صيدليه النور')).toBe('name');
    expect(matchPlace(p, 'نور')).toBe('name');
    expect(matchPlace(p, 'al nour')).toBe('name');
  });

  it('name: tolerates a typo in a longer word', () => {
    expect(matchPlace(place({ name: 'Damascene Restaurant' }), 'damascne')).toBe('name');
  });

  it('category: names, plurals, slug and keywords', () => {
    const p = place({ name: 'Al Nour' }, PHARMACY);
    expect(matchPlace(p, 'اجزخانة')).toBe('category');
    expect(matchPlace(p, 'pharmacy')).toBe('category');
    expect(matchPlace(p, 'صيدليات')).toBe('category');
    expect(matchPlace(place({}, CLINIC), 'دكتور')).toBe('category');
  });

  it('offering: a choice value implies its labels and keywords; offerings and menu items are searched', () => {
    expect(matchPlace(place({ attributeWords: cuisine('italian') }), 'بيتزا')).toBe('offering');
    expect(matchPlace(place({ attributeWords: cuisine('italian') }), 'ايطالي')).toBe('offering');
    expect(matchPlace(place({ attributeWords: cuisine('grills') }), 'كفته')).toBe('offering');
    // Migrated free text that isn't an option still counts as itself.
    expect(matchPlace(place({ attributeWords: cuisine('شامي') }), 'شامي')).toBe('offering');
    expect(matchPlace(place({ offerings: 'كريب، وافل' }), 'كريب')).toBe('offering');
    expect(matchPlace(place({ menuItems: [{ name: 'Chicken Shawarma', nameAr: 'شاورما فراخ' }] }), 'شاورما')).toBe(
      'offering',
    );
  });

  it('district', () => {
    expect(matchPlace(place({ district: 'الصوالح' }), 'صوالح')).toBe('district');
  });

  it('every word must match somewhere; the strongest field wins', () => {
    const p = place({ name: 'Pizza King', attributeWords: cuisine('italian'), district: 'المحطة' });
    expect(matchPlace(p, 'pizza محطه')).toBe('name');
    expect(matchPlace(p, 'pizza burger')).toBeNull();
  });

  it('no match and empty queries return null', () => {
    expect(matchPlace(place({ name: 'Pizza King' }), 'كشري')).toBeNull();
    expect(matchPlace(place({ name: 'Pizza King' }), '  ؟ ')).toBeNull();
  });

  it('attributeWords skips inactive and non-choice definitions', () => {
    expect(attributeWords([{ ...CUISINE, active: false }], { cuisine: 'italian' })).toEqual([]);
    expect(attributeWords([{ key: 'name', type: 'TEXT', active: true, options: [] }], { name: 'د. أحمد' })).toEqual([]);
    expect(
      attributeWords(
        [{ key: 'svc', type: 'MULTI_CHOICE', active: true, options: [{ value: 'a', labelAr: 'أ', labelEn: 'A' }] }],
        { svc: ['a', 'raw'] },
      ),
    ).toEqual(['أ', 'A', 'raw']);
  });

  it('short words do not fuzzy-match', () => {
    expect(matchPlace(place({ name: 'فول' }), 'فل')).toBeNull();
  });
});

describe('nameSimilarity (P2.6 duplicate detection)', () => {
  const THRESHOLD = 0.4;

  it('is 1 for the same name, however it is cased or spaced', () => {
    expect(nameSimilarity('Pizza King', 'pizza   king')).toBe(1);
  });

  it('matches Arabic spelling variants (ة/ه, ء dropped, article, diacritics)', () => {
    expect(nameSimilarity('صيدلية الشفاء', 'صيدليه الشفا')).toBeGreaterThanOrEqual(THRESHOLD);
    expect(nameSimilarity('صَيدلية الشفاء', 'صيدلية شفاء')).toBeGreaterThanOrEqual(THRESHOLD);
  });

  it('ignores word order and tolerates a typo in English', () => {
    expect(nameSimilarity('King Pizza', 'Pizza King')).toBe(1);
    expect(nameSimilarity('Pizza King', 'Pizza Kingg')).toBeGreaterThanOrEqual(THRESHOLD);
  });

  it('does not match different places', () => {
    expect(nameSimilarity('Pizza King', 'Grill House')).toBeLessThan(THRESHOLD);
    expect(nameSimilarity('صيدلية الشفاء', 'مطعم النيل')).toBeLessThan(THRESHOLD);
  });

  it('is 0 when either side has no words', () => {
    expect(nameSimilarity('', 'Pizza King')).toBe(0);
    expect(nameSimilarity('Pizza King', '  --  ')).toBe(0);
  });
});

describe('filler words in queries', () => {
  const pharmacy = place({ name: 'Al Nour Pharmacy', nameAr: 'صيدلية النور' }, PHARMACY);
  const dentist = place({ name: 'Dr Samir', offerings: 'دكتور اسنان' }, CLINIC);

  it('"عايز صيدلية" matches like "صيدلية"', () => {
    expect(matchPlace(pharmacy, 'صيدلية')).not.toBeNull();
    expect(matchPlace(pharmacy, 'عايز صيدلية')).toBe(matchPlace(pharmacy, 'صيدلية'));
    expect(matchPlace(pharmacy, 'فين صيدلية')).toBe(matchPlace(pharmacy, 'صيدلية'));
  });

  it('"فين صيدلية النور" matches by name', () => {
    expect(matchPlace(pharmacy, 'فين صيدلية النور')).toBe('name');
  });

  it('"محتاج دكتور اسنان" behaves like "دكتور اسنان"', () => {
    expect(matchPlace(dentist, 'دكتور اسنان')).not.toBeNull();
    expect(matchPlace(dentist, 'محتاج دكتور اسنان')).toBe(matchPlace(dentist, 'دكتور اسنان'));
    expect(matchPlace(pharmacy, 'محتاج دكتور اسنان')).toBeNull();
  });

  it('still requires the remaining words to match', () => {
    expect(matchPlace(pharmacy, 'عايز مطعم')).toBeNull();
  });

  it('a filler-only query falls back to the original words', () => {
    expect(queryWordsOf('عايز فين')).toEqual(['عايز', 'فين']);
    expect(matchPlace(pharmacy, 'عايز فين')).toBeNull();
    expect(matchPlace(place({ name: 'Open Now Cafe' }), 'open now')).toBe('name');
  });

  it('English "I need a pharmacy near me" behaves like "pharmacy"', () => {
    expect(queryWordsOf('I need a pharmacy near me')).toEqual(['pharmacy']);
    expect(matchPlace(pharmacy, 'I need a pharmacy near me')).toBe(matchPlace(pharmacy, 'pharmacy'));
  });

  it('matches spelling variants of filler (ة/ه, أ/ا, ى/ي)', () => {
    expect(SEARCH_FILLER_WORDS.has('عايزه')).toBe(true);
    expect(queryWordsOf('عايزة صيدلية قريبة')).toEqual(['صيدليه']);
    expect(queryWordsOf('أقرب صيدلية في المعادي')).toEqual(['صيدليه', 'معادي']);
  });
});
