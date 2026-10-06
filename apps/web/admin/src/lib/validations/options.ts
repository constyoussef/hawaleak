/**
 * Choice fields: stable ASCII key -> value stored in the database.
 * The stored values are existing data (mostly Arabic) and must not change;
 * the UI shows a translated label from `forms.options.<group>.<key>`.
 */
export const OPTIONS = {
  closingDay: {
    friday: 'الجمعة',
    saturday: 'السبت',
    fridaySaturday: 'الجمعة والسبت',
  },
  cuisineType: {
    egyptian: 'مصري',
    italian: 'إيطالي',
    american: 'أمريكي',
    asian: 'آسيوي',
    seafood: 'بحري',
    grills: 'مشويات',
    mixed: 'مشكل',
  },
  avgMealPrice: {
    under100: 'أقل من 100ج',
    from100to200: '100-200ج',
    from200to400: '200-400ج',
    over400: 'أكثر من 400ج',
  },
  cafeType: {
    specialty: 'Specialty Coffee',
    regular: 'كافيه عادي',
    chain: 'سلسلة',
    italian: 'إيطالي',
  },
  avgOrderPrice: {
    under100: 'أقل من 100ج',
    from100to200: '100-200ج',
    from200to350: '200-350ج',
    over350: 'أكثر من 350ج',
  },
  noiseLevel: {
    veryQuiet: 'هادي جداً',
    quiet: 'هادي',
    moderate: 'متوسط',
    loud: 'صاخب',
  },
  specialty: {
    ophthalmology: 'عيون',
    dentistry: 'أسنان',
    internal: 'باطنة',
    dermatology: 'جلدية',
    pediatrics: 'أطفال',
    obgyn: 'نساء وتوليد',
    orthopedics: 'عظام',
    cardiology: 'قلب',
    ent: 'أنف وأذن وحنجرة',
    neurology: 'مخ وأعصاب',
  },
  doctorTitle: {
    doctor: 'دكتور',
    professor: 'أستاذ دكتور',
    consultant: 'استشاري',
  },
  barbershopType: { men: 'رجالي', women: 'سيدات', unisex: 'رجالي وسيدات' },
  services: {
    haircut: 'حلاقة',
    beardStyling: 'تشكيل اللحية',
    womensHaircut: 'قص شعر سيدات',
    hairDye: 'صبغة شعر',
    keratin: 'كيراتين',
    manicure: 'مانيكير',
    pedicure: 'بيديكير',
    skincare: 'عناية بالبشرة',
  },
  avgWaitTime: {
    none: 'لا يوجد انتظار',
    under15: 'أقل من 15 دقيقة',
    from15to30: '15-30 دقيقة',
    over30: 'أكثر من 30 دقيقة',
  },
  priceRange: {
    budget: 'اقتصادي (أقل من 100ج)',
    mid: 'متوسط (100-250ج)',
    premium: 'مرتفع (250ج+)',
  },
  gymType: {
    general: 'جيم عام',
    ladies: 'لادي جيم',
    mixed: 'جيم عام ولادي',
    crossfit: 'CrossFit',
    yogaPilates: 'يوغا وبيلاتيس',
    martialArts: 'فنون قتالية',
  },
  activities: {
    cardio: 'كارديو',
    weightlifting: 'رفع أثقال',
    crossfit: 'CrossFit',
    yoga: 'يوغا',
    pilates: 'بيلاتيس',
    zumba: 'زومبا',
    swimming: 'سباحة',
    martialArts: 'فنون قتالية',
    boxing: 'بوكسينج',
    spinning: 'سبينينج',
  },
  subscriptionSystems: {
    monthly: 'شهري',
    quarterly: 'ربع سنوي',
    semiAnnual: 'نصف سنوي',
    annual: 'سنوي',
    daily: 'يومي',
  },
  monthlyPriceRange: {
    under500: 'أقل من 500ج',
    from500to1000: '500-1000ج',
    from1000to2000: '1000-2000ج',
    over2000: 'أكثر من 2000ج',
  },
} as const

export type OptionGroup = keyof typeof OPTIONS
