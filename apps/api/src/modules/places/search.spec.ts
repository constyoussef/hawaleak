import { PlaceType } from '@prisma/client';
import { matchPlace, normalizeText, similarity, tokenize, type SearchablePlace } from './search';

const place = (o: Partial<SearchablePlace>): SearchablePlace => ({
  name: 'x',
  nameAr: null,
  type: PlaceType.RESTAURANT,
  district: null,
  cuisineType: null,
  offerings: null,
  menuItems: [],
  ...o,
});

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
    const p = place({ name: 'Al Nour Pharmacy', nameAr: 'صيدلية النور', type: PlaceType.PHARMACY });
    expect(matchPlace(p, 'صيدليه النور')).toBe('name');
    expect(matchPlace(p, 'نور')).toBe('name');
    expect(matchPlace(p, 'al nour')).toBe('name');
  });

  it('name: tolerates a typo in a longer word', () => {
    expect(matchPlace(place({ name: 'Damascene Restaurant' }), 'damascne')).toBe('name');
  });

  it('category: type words and synonyms', () => {
    const p = place({ name: 'Al Nour', type: PlaceType.PHARMACY });
    expect(matchPlace(p, 'اجزخانة')).toBe('category');
    expect(matchPlace(p, 'pharmacy')).toBe('category');
    expect(matchPlace(place({ type: PlaceType.CLINIC }), 'دكتور')).toBe('category');
  });

  it('offering: cuisine implies dishes; offerings and menu items are searched', () => {
    expect(matchPlace(place({ cuisineType: 'إيطالي' }), 'بيتزا')).toBe('offering');
    expect(matchPlace(place({ cuisineType: 'مشويات' }), 'كفته')).toBe('offering');
    expect(matchPlace(place({ offerings: 'كريب، وافل' }), 'كريب')).toBe('offering');
    expect(matchPlace(place({ menuItems: [{ name: 'Chicken Shawarma', nameAr: 'شاورما فراخ' }] }), 'شاورما')).toBe(
      'offering',
    );
  });

  it('district', () => {
    expect(matchPlace(place({ district: 'الصوالح' }), 'صوالح')).toBe('district');
  });

  it('every word must match somewhere; the strongest field wins', () => {
    const p = place({ name: 'Pizza King', cuisineType: 'إيطالي', district: 'المحطة' });
    expect(matchPlace(p, 'pizza محطه')).toBe('name');
    expect(matchPlace(p, 'pizza burger')).toBeNull();
  });

  it('no match and empty queries return null', () => {
    expect(matchPlace(place({ name: 'Pizza King' }), 'كشري')).toBeNull();
    expect(matchPlace(place({ name: 'Pizza King' }), '  ؟ ')).toBeNull();
  });

  it('short words do not fuzzy-match', () => {
    expect(matchPlace(place({ name: 'فول' }), 'فل')).toBeNull();
  });
});
