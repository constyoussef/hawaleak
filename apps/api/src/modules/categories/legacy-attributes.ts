/**
 * GENERATED with the M1.2 migration (prisma/migrations/20261209120000_categories_as_data)
 * from the admin's options and labels. Maps the six legacy categories' attribute keys
 * to their former type-specific Place columns, for compatibility with installed apps
 * until those columns are dropped (after M3). Do not edit by hand without the SQL.
 */
import { PlaceType } from '@prisma/client';

export type LegacyAttributeType = 'BOOL' | 'CHOICE' | 'MULTI_CHOICE' | 'TEXT';

export interface LegacyAttribute {
  key: string;
  column: string;
  type: LegacyAttributeType;
  /** Option value -> the value the legacy column stores. */
  legacy?: Record<string, string>;
}

export const LEGACY_CATEGORY_IDS: Record<PlaceType, string> = {
  PHARMACY: 'cat_pharmacy',
  RESTAURANT: 'cat_restaurant',
  CLINIC: 'cat_clinic',
  CAFE: 'cat_cafe',
  BARBERSHOP: 'cat_barbershop',
  GYM: 'cat_gym',
};

export const LEGACY_ATTRIBUTES: Record<PlaceType, LegacyAttribute[]> = {
  PHARMACY: [
    { key: 'pharmacistName', column: 'pharmacistName', type: 'TEXT' },
    { key: 'bloodPressure', column: 'hasBloodPressure', type: 'BOOL' },
    { key: 'bloodSugar', column: 'hasBloodSugar', type: 'BOOL' },
    { key: 'labTests', column: 'hasLabTests', type: 'BOOL' },
    { key: 'cosmetics', column: 'hasCosmeticsSection', type: 'BOOL' },
    { key: 'insurance', column: 'acceptsInsurance', type: 'BOOL' },
    { key: 'insuranceTypes', column: 'insuranceTypes', type: 'TEXT' },
  ],
  RESTAURANT: [
    { key: 'cuisine', column: 'cuisineType', type: 'CHOICE', legacy: { egyptian: 'مصري', italian: 'إيطالي', american: 'أمريكي', asian: 'آسيوي', seafood: 'بحري', grills: 'مشويات', mixed: 'مشكل' } },
    { key: 'mealPrice', column: 'avgMealPrice', type: 'CHOICE', legacy: { under100: 'أقل من 100ج', from100to200: '100-200ج', from200to400: '200-400ج', over400: 'أكثر من 400ج' } },
    { key: 'tableReservation', column: 'hasTableReservation', type: 'BOOL' },
    { key: 'outdoorSeating', column: 'hasOutdoorSeating', type: 'BOOL' },
  ],
  CLINIC: [
    { key: 'onlineBooking', column: 'hasOnlineBooking', type: 'BOOL' },
    { key: 'insurance', column: 'acceptsClinicInsurance', type: 'BOOL' },
    { key: 'insuranceTypes', column: 'clinicInsuranceTypes', type: 'TEXT' },
    { key: 'specialty', column: 'specialty', type: 'TEXT' },
    { key: 'doctorName', column: 'doctorName', type: 'TEXT' },
    { key: 'doctorTitle', column: 'doctorTitle', type: 'TEXT' },
    { key: 'consultationFee', column: 'consultationFee', type: 'TEXT' },
    { key: 'attendanceDays', column: 'attendanceDays', type: 'TEXT' },
    { key: 'multipleDoctors', column: 'hasMultipleDoctors', type: 'BOOL' },
  ],
  CAFE: [
    { key: 'cafeType', column: 'cafeType', type: 'CHOICE', legacy: { specialty: 'Specialty Coffee', regular: 'كافيه عادي', chain: 'سلسلة', italian: 'إيطالي' } },
    { key: 'orderPrice', column: 'avgOrderPrice', type: 'CHOICE', legacy: { under100: 'أقل من 100ج', from100to200: '100-200ج', from200to350: '200-350ج', over350: 'أكثر من 350ج' } },
    { key: 'freeWifi', column: 'hasFreeWifi', type: 'BOOL' },
    { key: 'goodForWork', column: 'suitableForWork', type: 'BOOL' },
    { key: 'chargingSpots', column: 'hasChargingSpots', type: 'BOOL' },
    { key: 'noiseLevel', column: 'noiseLevel', type: 'CHOICE', legacy: { veryQuiet: 'هادي جداً', quiet: 'هادي', moderate: 'متوسط', loud: 'صاخب' } },
  ],
  BARBERSHOP: [
    { key: 'barbershopType', column: 'barbershopType', type: 'CHOICE', legacy: { men: 'رجالي', women: 'سيدات', unisex: 'رجالي وسيدات' } },
    { key: 'chairCount', column: 'chairCount', type: 'TEXT' },
    { key: 'services', column: 'services', type: 'MULTI_CHOICE', legacy: { haircut: 'حلاقة', beardStyling: 'تشكيل اللحية', womensHaircut: 'قص شعر سيدات', hairDye: 'صبغة شعر', keratin: 'كيراتين', manicure: 'مانيكير', pedicure: 'بيديكير', skincare: 'عناية بالبشرة' } },
    { key: 'booking', column: 'hasBooking', type: 'BOOL' },
    { key: 'walkIn', column: 'acceptsWalkIn', type: 'BOOL' },
    { key: 'waitTime', column: 'avgWaitTime', type: 'CHOICE', legacy: { none: 'لا يوجد انتظار', under15: 'أقل من 15 دقيقة', from15to30: '15-30 دقيقة', over30: 'أكثر من 30 دقيقة' } },
    { key: 'priceRange', column: 'priceRange', type: 'CHOICE', legacy: { budget: 'اقتصادي (أقل من 100ج)', mid: 'متوسط (100-250ج)', premium: 'مرتفع (250ج+)' } },
  ],
  GYM: [
    { key: 'gymType', column: 'gymType', type: 'CHOICE', legacy: { general: 'جيم عام', ladies: 'لادي جيم', mixed: 'جيم عام ولادي', crossfit: 'CrossFit', yogaPilates: 'يوغا وبيلاتيس', martialArts: 'فنون قتالية' } },
    { key: 'activities', column: 'activities', type: 'MULTI_CHOICE', legacy: { cardio: 'كارديو', weightlifting: 'رفع أثقال', crossfit: 'CrossFit', yoga: 'يوغا', pilates: 'بيلاتيس', zumba: 'زومبا', swimming: 'سباحة', martialArts: 'فنون قتالية', boxing: 'بوكسينج', spinning: 'سبينينج' } },
    { key: 'personalTrainer', column: 'hasPersonalTrainer', type: 'BOOL' },
    { key: 'pool', column: 'hasPool', type: 'BOOL' },
    { key: 'sauna', column: 'hasSauna', type: 'BOOL' },
    { key: 'lockers', column: 'hasLockers', type: 'BOOL' },
    { key: 'cafeteria', column: 'hasCafeteria', type: 'BOOL' },
    { key: 'parking', column: 'hasParking', type: 'BOOL' },
    { key: 'subscriptions', column: 'subscriptionSystems', type: 'MULTI_CHOICE', legacy: { monthly: 'شهري', quarterly: 'ربع سنوي', semiAnnual: 'نصف سنوي', annual: 'سنوي', daily: 'يومي' } },
    { key: 'monthlyPrice', column: 'monthlyPriceRange', type: 'CHOICE', legacy: { under500: 'أقل من 500ج', from500to1000: '500-1000ج', from1000to2000: '1000-2000ج', over2000: 'أكثر من 2000ج' } },
  ],
};
