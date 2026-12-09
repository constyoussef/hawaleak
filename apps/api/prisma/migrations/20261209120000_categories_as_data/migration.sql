-- M1.2 Categories as data (ADR-026). Generated from the admin's options
-- and labels; data steps are idempotent. Legacy columns stay (read-only
-- for new code) until after M3.

CREATE TYPE "AttributeType" AS ENUM ('BOOL', 'CHOICE', 'MULTI_CHOICE', 'NUMBER', 'TEXT');

CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "pluralAr" TEXT NOT NULL,
    "pluralEn" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "colorKey" TEXT NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "supportsDoctors" BOOLEAN NOT NULL DEFAULT false,
    "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "legacyType" "PlaceType",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");
CREATE UNIQUE INDEX "Category_legacyType_key" ON "Category"("legacyType");

CREATE TABLE "AttributeDefinition" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "type" "AttributeType" NOT NULL,
    "labelAr" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "options" JSONB NOT NULL DEFAULT '[]',
    "unit" TEXT,
    "filterable" BOOLEAN NOT NULL DEFAULT false,
    "showOnCard" BOOLEAN NOT NULL DEFAULT false,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AttributeDefinition_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AttributeDefinition_categoryId_key_key" ON "AttributeDefinition"("categoryId", "key");
ALTER TABLE "AttributeDefinition" ADD CONSTRAINT "AttributeDefinition_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The six built-in categories
INSERT INTO "Category" ("id", "slug", "nameAr", "nameEn", "pluralAr", "pluralEn", "icon", "colorKey", "sort", "supportsDoctors", "keywords", "legacyType") VALUES ('cat_pharmacy', 'pharmacy', 'صيدلية', 'Pharmacy', 'صيدليات', 'Pharmacies', 'medkit', 'teal', 1, false, ARRAY['صيدلية', 'صيدليات', 'اجزخانة', 'اجزاخانة', 'دوا', 'دواء', 'pharmacy', 'drugstore']::TEXT[], 'PHARMACY') ON CONFLICT DO NOTHING;
INSERT INTO "Category" ("id", "slug", "nameAr", "nameEn", "pluralAr", "pluralEn", "icon", "colorKey", "sort", "supportsDoctors", "keywords", "legacyType") VALUES ('cat_restaurant', 'restaurant', 'مطعم', 'Restaurant', 'مطاعم', 'Restaurants', 'restaurant', 'orange', 2, false, ARRAY['مطعم', 'مطاعم', 'اكل', 'أكل', 'restaurant', 'food']::TEXT[], 'RESTAURANT') ON CONFLICT DO NOTHING;
INSERT INTO "Category" ("id", "slug", "nameAr", "nameEn", "pluralAr", "pluralEn", "icon", "colorKey", "sort", "supportsDoctors", "keywords", "legacyType") VALUES ('cat_clinic', 'clinic', 'عيادة', 'Clinic', 'عيادات', 'Clinics', 'medical', 'indigo', 3, true, ARRAY['عيادة', 'عيادات', 'دكتور', 'دكاترة', 'طبيب', 'مركز طبي', 'clinic', 'doctor']::TEXT[], 'CLINIC') ON CONFLICT DO NOTHING;
INSERT INTO "Category" ("id", "slug", "nameAr", "nameEn", "pluralAr", "pluralEn", "icon", "colorKey", "sort", "supportsDoctors", "keywords", "legacyType") VALUES ('cat_cafe', 'cafe', 'كافيه', 'Cafe', 'كافيهات', 'Cafes', 'cafe', 'brown', 4, false, ARRAY['كافيه', 'كافيهات', 'قهوة', 'قهوه', 'مقهى', 'cafe', 'coffee']::TEXT[], 'CAFE') ON CONFLICT DO NOTHING;
INSERT INTO "Category" ("id", "slug", "nameAr", "nameEn", "pluralAr", "pluralEn", "icon", "colorKey", "sort", "supportsDoctors", "keywords", "legacyType") VALUES ('cat_barbershop', 'barbershop', 'صالون حلاقة', 'Barbershop', 'حلاقين', 'Barbershops', 'cut', 'violet', 5, false, ARRAY['حلاق', 'حلاقة', 'كوافير', 'barber', 'barbershop']::TEXT[], 'BARBERSHOP') ON CONFLICT DO NOTHING;
INSERT INTO "Category" ("id", "slug", "nameAr", "nameEn", "pluralAr", "pluralEn", "icon", "colorKey", "sort", "supportsDoctors", "keywords", "legacyType") VALUES ('cat_gym', 'gym', 'جيم', 'Gym', 'جيم', 'Gyms', 'barbell', 'olive', 6, false, ARRAY['جيم', 'نادي رياضي', 'جمانزيوم', 'gym', 'fitness']::TEXT[], 'GYM') ON CONFLICT DO NOTHING;

-- Attribute definitions for their former type-specific columns
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_pharmacy_pharmacistName', 'cat_pharmacy', 'pharmacistName', 'TEXT', 'اسم الصيدلي المسؤول', 'Pharmacist in charge', '[]'::jsonb, false, false, 1, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_pharmacy_bloodPressure', 'cat_pharmacy', 'bloodPressure', 'BOOL', 'قياس ضغط الدم', 'Blood pressure check', '[]'::jsonb, true, false, 2, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_pharmacy_bloodSugar', 'cat_pharmacy', 'bloodSugar', 'BOOL', 'قياس السكر', 'Blood sugar check', '[]'::jsonb, true, false, 3, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_pharmacy_labTests', 'cat_pharmacy', 'labTests', 'BOOL', 'تحاليل طبية', 'Lab tests', '[]'::jsonb, false, false, 4, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_pharmacy_cosmetics', 'cat_pharmacy', 'cosmetics', 'BOOL', 'قسم مستحضرات تجميل والعناية', 'Cosmetics & personal care section', '[]'::jsonb, false, false, 5, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_pharmacy_insurance', 'cat_pharmacy', 'insurance', 'BOOL', 'تعاقدات تأمين صحي', 'Health insurance contracts', '[]'::jsonb, true, false, 6, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_pharmacy_insuranceTypes', 'cat_pharmacy', 'insuranceTypes', 'TEXT', 'أنواع التأمين المقبولة', 'Accepted insurance', '[]'::jsonb, false, false, 7, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_restaurant_cuisine', 'cat_restaurant', 'cuisine', 'CHOICE', 'نوع المطبخ', 'Cuisine', '[{"value": "egyptian", "labelAr": "مصري", "labelEn": "Egyptian", "keywords": ["كشري", "فول", "طعمية", "فلافل", "محشي", "egyptian", "koshary"]}, {"value": "italian", "labelAr": "إيطالي", "labelEn": "Italian", "keywords": ["بيتزا", "باستا", "مكرونة", "italian", "pizza", "pasta"]}, {"value": "american", "labelAr": "أمريكي", "labelEn": "American", "keywords": ["برجر", "بيرجر", "فرايز", "american", "burger"]}, {"value": "asian", "labelAr": "آسيوي", "labelEn": "Asian", "keywords": ["سوشي", "نودلز", "صيني", "asian", "sushi", "chinese"]}, {"value": "seafood", "labelAr": "بحري", "labelEn": "Seafood", "keywords": ["سمك", "جمبري", "سي فود", "seafood", "fish"]}, {"value": "grills", "labelAr": "مشويات", "labelEn": "Grills", "keywords": ["كباب", "كفتة", "فراخ مشوية", "مشوي", "grill", "grills", "kebab"]}, {"value": "mixed", "labelAr": "مشكل", "labelEn": "Mixed", "keywords": []}]'::jsonb, true, true, 1, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_restaurant_mealPrice', 'cat_restaurant', 'mealPrice', 'CHOICE', 'متوسط سعر الوجبة', 'Average meal price', '[{"value": "under100", "labelAr": "أقل من 100ج", "labelEn": "Under 100 EGP", "keywords": []}, {"value": "from100to200", "labelAr": "100-200ج", "labelEn": "100–200 EGP", "keywords": []}, {"value": "from200to400", "labelAr": "200-400ج", "labelEn": "200–400 EGP", "keywords": []}, {"value": "over400", "labelAr": "أكثر من 400ج", "labelEn": "Over 400 EGP", "keywords": []}]'::jsonb, false, false, 2, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_restaurant_tableReservation', 'cat_restaurant', 'tableReservation', 'BOOL', 'حجز طاولات مسبق', 'Table reservations', '[]'::jsonb, false, false, 3, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_restaurant_outdoorSeating', 'cat_restaurant', 'outdoorSeating', 'BOOL', 'جلسات خارجية', 'Outdoor seating', '[]'::jsonb, true, false, 4, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_clinic_onlineBooking', 'cat_clinic', 'onlineBooking', 'BOOL', 'إمكانية الحجز أونلاين', 'Online booking', '[]'::jsonb, false, false, 1, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_clinic_insurance', 'cat_clinic', 'insurance', 'BOOL', 'تقبل التأمين الطبي', 'Accepts medical insurance', '[]'::jsonb, true, false, 2, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_clinic_insuranceTypes', 'cat_clinic', 'insuranceTypes', 'TEXT', 'تأمين العيادة', 'Clinic insurance', '[]'::jsonb, false, false, 3, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_clinic_specialty', 'cat_clinic', 'specialty', 'TEXT', 'التخصص', 'Specialty', '[]'::jsonb, false, false, 4, false) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_clinic_doctorName', 'cat_clinic', 'doctorName', 'TEXT', 'اسم الطبيب', 'Doctor name', '[]'::jsonb, false, false, 5, false) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_clinic_doctorTitle', 'cat_clinic', 'doctorTitle', 'TEXT', 'لقب الطبيب', 'Doctor title', '[]'::jsonb, false, false, 6, false) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_clinic_consultationFee', 'cat_clinic', 'consultationFee', 'TEXT', 'سعر الكشف', 'Consultation fee', '[]'::jsonb, false, false, 7, false) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_clinic_attendanceDays', 'cat_clinic', 'attendanceDays', 'TEXT', 'أيام الحضور', 'Attendance days', '[]'::jsonb, false, false, 8, false) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_clinic_multipleDoctors', 'cat_clinic', 'multipleDoctors', 'BOOL', 'أكثر من طبيب', 'Several doctors', '[]'::jsonb, false, false, 9, false) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_cafe_cafeType', 'cat_cafe', 'cafeType', 'CHOICE', 'تصنيف الكافيه', 'Cafe category', '[{"value": "specialty", "labelAr": "Specialty Coffee", "labelEn": "Specialty coffee", "keywords": []}, {"value": "regular", "labelAr": "كافيه عادي", "labelEn": "Regular cafe", "keywords": []}, {"value": "chain", "labelAr": "سلسلة (Chain)", "labelEn": "Chain", "keywords": []}, {"value": "italian", "labelAr": "إيطالي", "labelEn": "Italian", "keywords": []}]'::jsonb, false, true, 1, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_cafe_orderPrice', 'cat_cafe', 'orderPrice', 'CHOICE', 'متوسط سعر المشروب', 'Average drink price', '[{"value": "under100", "labelAr": "أقل من 100ج", "labelEn": "Under 100 EGP", "keywords": []}, {"value": "from100to200", "labelAr": "100-200ج", "labelEn": "100–200 EGP", "keywords": []}, {"value": "from200to350", "labelAr": "200-350ج", "labelEn": "200–350 EGP", "keywords": []}, {"value": "over350", "labelAr": "أكثر من 350ج", "labelEn": "Over 350 EGP", "keywords": []}]'::jsonb, false, false, 2, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_cafe_freeWifi', 'cat_cafe', 'freeWifi', 'BOOL', 'واي فاي مجاني', 'Free Wi-Fi', '[]'::jsonb, true, false, 3, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_cafe_goodForWork', 'cat_cafe', 'goodForWork', 'BOOL', 'مناسب للعمل والدراسة', 'Good for work & study', '[]'::jsonb, true, false, 4, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_cafe_chargingSpots', 'cat_cafe', 'chargingSpots', 'BOOL', 'مقابس كهرباء وشواحن متوفرة', 'Power outlets / charging', '[]'::jsonb, false, false, 5, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_cafe_noiseLevel', 'cat_cafe', 'noiseLevel', 'CHOICE', 'مستوى الضوضاء والهدوء', 'Noise level', '[{"value": "veryQuiet", "labelAr": "هادي جداً", "labelEn": "Very quiet", "keywords": []}, {"value": "quiet", "labelAr": "هادي", "labelEn": "Quiet", "keywords": []}, {"value": "moderate", "labelAr": "متوسط", "labelEn": "Moderate", "keywords": []}, {"value": "loud", "labelAr": "صاخب", "labelEn": "Loud", "keywords": []}]'::jsonb, false, false, 6, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_barbershop_barbershopType', 'cat_barbershop', 'barbershopType', 'CHOICE', 'نوع الصالون', 'Salon type', '[{"value": "men", "labelAr": "رجالي", "labelEn": "Men", "keywords": []}, {"value": "women", "labelAr": "سيدات", "labelEn": "Women", "keywords": []}, {"value": "unisex", "labelAr": "رجالي وسيدات", "labelEn": "Men & women", "keywords": []}]'::jsonb, true, true, 1, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_barbershop_chairCount', 'cat_barbershop', 'chairCount', 'TEXT', 'عدد الكراسي', 'Number of chairs', '[]'::jsonb, false, false, 2, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_barbershop_services', 'cat_barbershop', 'services', 'MULTI_CHOICE', 'الخدمات المتاحة بالصالون', 'Services offered', '[{"value": "haircut", "labelAr": "حلاقة", "labelEn": "Haircut", "keywords": []}, {"value": "beardStyling", "labelAr": "تشكيل اللحية", "labelEn": "Beard styling", "keywords": []}, {"value": "womensHaircut", "labelAr": "قص شعر سيدات", "labelEn": "Women''s haircut", "keywords": []}, {"value": "hairDye", "labelAr": "صبغة شعر", "labelEn": "Hair dye", "keywords": []}, {"value": "keratin", "labelAr": "كيراتين", "labelEn": "Keratin", "keywords": []}, {"value": "manicure", "labelAr": "مانيكير", "labelEn": "Manicure", "keywords": []}, {"value": "pedicure", "labelAr": "بيديكير", "labelEn": "Pedicure", "keywords": []}, {"value": "skincare", "labelAr": "عناية بالبشرة", "labelEn": "Skincare", "keywords": []}]'::jsonb, true, false, 3, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_barbershop_booking', 'cat_barbershop', 'booking', 'BOOL', 'يتطلب حجز مسبق', 'Requires booking', '[]'::jsonb, false, false, 4, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_barbershop_walkIn', 'cat_barbershop', 'walkIn', 'BOOL', 'يقبل الدخول المباشر بدون حجز', 'Accepts walk-ins', '[]'::jsonb, false, false, 5, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_barbershop_waitTime', 'cat_barbershop', 'waitTime', 'CHOICE', 'متوسط وقت الانتظار', 'Average wait time', '[{"value": "none", "labelAr": "لا يوجد انتظار", "labelEn": "No wait", "keywords": []}, {"value": "under15", "labelAr": "أقل من 15 دقيقة", "labelEn": "Under 15 min", "keywords": []}, {"value": "from15to30", "labelAr": "15-30 دقيقة", "labelEn": "15–30 min", "keywords": []}, {"value": "over30", "labelAr": "أكثر من 30 دقيقة", "labelEn": "Over 30 min", "keywords": []}]'::jsonb, false, false, 6, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_barbershop_priceRange', 'cat_barbershop', 'priceRange', 'CHOICE', 'فئة الأسعار', 'Price range', '[{"value": "budget", "labelAr": "اقتصادي (أقل من 100ج)", "labelEn": "Budget (under 100 EGP)", "keywords": []}, {"value": "mid", "labelAr": "متوسط (100-250ج)", "labelEn": "Mid-range (100–250 EGP)", "keywords": []}, {"value": "premium", "labelAr": "مرتفع (250ج+)", "labelEn": "Premium (250+ EGP)", "keywords": []}]'::jsonb, false, false, 7, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_gym_gymType', 'cat_gym', 'gymType', 'CHOICE', 'نوع الجيم', 'Gym type', '[{"value": "general", "labelAr": "جيم عام", "labelEn": "General gym", "keywords": []}, {"value": "ladies", "labelAr": "لادي جيم (Ladies Only)", "labelEn": "Ladies only", "keywords": []}, {"value": "mixed", "labelAr": "جيم عام ولادي (مختلط/أوقات منفصلة)", "labelEn": "General + ladies (separate times)", "keywords": []}, {"value": "crossfit", "labelAr": "CrossFit", "labelEn": "CrossFit", "keywords": []}, {"value": "yogaPilates", "labelAr": "يوغا وبيلاتيس", "labelEn": "Yoga & Pilates", "keywords": []}, {"value": "martialArts", "labelAr": "فنون قتالية", "labelEn": "Martial arts", "keywords": []}]'::jsonb, true, true, 1, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_gym_activities', 'cat_gym', 'activities', 'MULTI_CHOICE', 'الأنشطة والتمارين المتاحة', 'Activities & training', '[{"value": "cardio", "labelAr": "كارديو", "labelEn": "Cardio", "keywords": []}, {"value": "weightlifting", "labelAr": "رفع أثقال", "labelEn": "Weightlifting", "keywords": []}, {"value": "crossfit", "labelAr": "CrossFit", "labelEn": "CrossFit", "keywords": []}, {"value": "yoga", "labelAr": "يوغا", "labelEn": "Yoga", "keywords": []}, {"value": "pilates", "labelAr": "بيلاتيس", "labelEn": "Pilates", "keywords": []}, {"value": "zumba", "labelAr": "زومبا", "labelEn": "Zumba", "keywords": []}, {"value": "swimming", "labelAr": "سباحة", "labelEn": "Swimming", "keywords": []}, {"value": "martialArts", "labelAr": "فنون قتالية", "labelEn": "Martial arts", "keywords": []}, {"value": "boxing", "labelAr": "بوكسينج", "labelEn": "Boxing", "keywords": []}, {"value": "spinning", "labelAr": "سبينينج", "labelEn": "Spinning", "keywords": []}]'::jsonb, true, false, 2, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_gym_personalTrainer', 'cat_gym', 'personalTrainer', 'BOOL', 'مدرب شخصي', 'Personal trainer', '[]'::jsonb, false, false, 3, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_gym_pool', 'cat_gym', 'pool', 'BOOL', 'حمام سباحة', 'Swimming pool', '[]'::jsonb, true, false, 4, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_gym_sauna', 'cat_gym', 'sauna', 'BOOL', 'ساونا وجاكوزي', 'Sauna / spa', '[]'::jsonb, false, false, 5, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_gym_lockers', 'cat_gym', 'lockers', 'BOOL', 'خزائن للأمانات', 'Lockers', '[]'::jsonb, false, false, 6, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_gym_cafeteria', 'cat_gym', 'cafeteria', 'BOOL', 'كافيتريا / بار بروتين', 'Cafeteria / protein bar', '[]'::jsonb, false, false, 7, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_gym_parking', 'cat_gym', 'parking', 'BOOL', 'موقف سيارات', 'Parking', '[]'::jsonb, false, false, 8, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_gym_subscriptions', 'cat_gym', 'subscriptions', 'MULTI_CHOICE', 'أنظمة الاشتراك', 'Membership plans', '[{"value": "monthly", "labelAr": "شهري", "labelEn": "Monthly", "keywords": []}, {"value": "quarterly", "labelAr": "ربع سنوي", "labelEn": "Quarterly", "keywords": []}, {"value": "semiAnnual", "labelAr": "نصف سنوي", "labelEn": "Semi-annual", "keywords": []}, {"value": "annual", "labelAr": "سنوي", "labelEn": "Annual", "keywords": []}, {"value": "daily", "labelAr": "يومي", "labelEn": "Daily", "keywords": []}]'::jsonb, false, false, 9, true) ON CONFLICT DO NOTHING;
INSERT INTO "AttributeDefinition" ("id", "categoryId", "key", "type", "labelAr", "labelEn", "options", "filterable", "showOnCard", "sort", "active") VALUES ('attr_gym_monthlyPrice', 'cat_gym', 'monthlyPrice', 'CHOICE', 'فئة الاشتراك الشهري', 'Monthly membership price', '[{"value": "under500", "labelAr": "أقل من 500ج", "labelEn": "Under 500 EGP", "keywords": []}, {"value": "from500to1000", "labelAr": "500-1000ج", "labelEn": "500–1,000 EGP", "keywords": []}, {"value": "from1000to2000", "labelAr": "1000-2000ج", "labelEn": "1,000–2,000 EGP", "keywords": []}, {"value": "over2000", "labelAr": "أكثر من 2000ج", "labelEn": "Over 2,000 EGP", "keywords": []}]'::jsonb, false, false, 10, true) ON CONFLICT DO NOTHING;

-- Place: category + attributes; type becomes optional (new categories leave it null)
ALTER TABLE "Place" ADD COLUMN "categoryId" TEXT;
ALTER TABLE "Place" ADD COLUMN "attributes" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "Place" ALTER COLUMN "type" DROP NOT NULL;

UPDATE "Place" p SET "categoryId" = c."id" FROM "Category" c WHERE c."legacyType" = p."type" AND p."categoryId" IS NULL;

-- PHARMACY
UPDATE "Place" p SET "attributes" = jsonb_strip_nulls(jsonb_build_object(
    'pharmacistName', to_jsonb(NULLIF(btrim(p."pharmacistName"), '')),
    'bloodPressure', to_jsonb(p."hasBloodPressure"),
    'bloodSugar', to_jsonb(p."hasBloodSugar"),
    'labTests', to_jsonb(p."hasLabTests"),
    'cosmetics', to_jsonb(p."hasCosmeticsSection"),
    'insurance', to_jsonb(p."acceptsInsurance"),
    'insuranceTypes', to_jsonb(NULLIF(btrim(p."insuranceTypes"), ''))
)) WHERE p."type" = 'PHARMACY' AND p."attributes" = '{}'::jsonb;
-- RESTAURANT
UPDATE "Place" p SET "attributes" = jsonb_strip_nulls(jsonb_build_object(
    'cuisine', to_jsonb(NULLIF(CASE btrim(p."cuisineType") WHEN 'مصري' THEN 'egyptian' WHEN 'إيطالي' THEN 'italian' WHEN 'أمريكي' THEN 'american' WHEN 'آسيوي' THEN 'asian' WHEN 'بحري' THEN 'seafood' WHEN 'مشويات' THEN 'grills' WHEN 'مشكل' THEN 'mixed' ELSE btrim(p."cuisineType") END, '')),
    'mealPrice', to_jsonb(NULLIF(CASE btrim(p."avgMealPrice") WHEN 'أقل من 100ج' THEN 'under100' WHEN '100-200ج' THEN 'from100to200' WHEN '200-400ج' THEN 'from200to400' WHEN 'أكثر من 400ج' THEN 'over400' ELSE btrim(p."avgMealPrice") END, '')),
    'tableReservation', to_jsonb(p."hasTableReservation"),
    'outdoorSeating', to_jsonb(p."hasOutdoorSeating")
)) WHERE p."type" = 'RESTAURANT' AND p."attributes" = '{}'::jsonb;
-- CLINIC
UPDATE "Place" p SET "attributes" = jsonb_strip_nulls(jsonb_build_object(
    'onlineBooking', to_jsonb(p."hasOnlineBooking"),
    'insurance', to_jsonb(p."acceptsClinicInsurance"),
    'insuranceTypes', to_jsonb(NULLIF(btrim(p."clinicInsuranceTypes"), '')),
    'specialty', to_jsonb(NULLIF(btrim(p."specialty"), '')),
    'doctorName', to_jsonb(NULLIF(btrim(p."doctorName"), '')),
    'doctorTitle', to_jsonb(NULLIF(btrim(p."doctorTitle"), '')),
    'consultationFee', to_jsonb(NULLIF(btrim(p."consultationFee"), '')),
    'attendanceDays', to_jsonb(NULLIF(btrim(p."attendanceDays"), '')),
    'multipleDoctors', to_jsonb(p."hasMultipleDoctors")
)) WHERE p."type" = 'CLINIC' AND p."attributes" = '{}'::jsonb;
-- CAFE
UPDATE "Place" p SET "attributes" = jsonb_strip_nulls(jsonb_build_object(
    'cafeType', to_jsonb(NULLIF(CASE btrim(p."cafeType") WHEN 'Specialty Coffee' THEN 'specialty' WHEN 'كافيه عادي' THEN 'regular' WHEN 'سلسلة' THEN 'chain' WHEN 'إيطالي' THEN 'italian' ELSE btrim(p."cafeType") END, '')),
    'orderPrice', to_jsonb(NULLIF(CASE btrim(p."avgOrderPrice") WHEN 'أقل من 100ج' THEN 'under100' WHEN '100-200ج' THEN 'from100to200' WHEN '200-350ج' THEN 'from200to350' WHEN 'أكثر من 350ج' THEN 'over350' ELSE btrim(p."avgOrderPrice") END, '')),
    'freeWifi', to_jsonb(p."hasFreeWifi"),
    'goodForWork', to_jsonb(p."suitableForWork"),
    'chargingSpots', to_jsonb(p."hasChargingSpots"),
    'noiseLevel', to_jsonb(NULLIF(CASE btrim(p."noiseLevel") WHEN 'هادي جداً' THEN 'veryQuiet' WHEN 'هادي' THEN 'quiet' WHEN 'متوسط' THEN 'moderate' WHEN 'صاخب' THEN 'loud' ELSE btrim(p."noiseLevel") END, ''))
)) WHERE p."type" = 'CAFE' AND p."attributes" = '{}'::jsonb;
-- BARBERSHOP
UPDATE "Place" p SET "attributes" = jsonb_strip_nulls(jsonb_build_object(
    'barbershopType', to_jsonb(NULLIF(CASE btrim(p."barbershopType") WHEN 'رجالي' THEN 'men' WHEN 'سيدات' THEN 'women' WHEN 'رجالي وسيدات' THEN 'unisex' ELSE btrim(p."barbershopType") END, '')),
    'chairCount', to_jsonb(NULLIF(btrim(p."chairCount"), '')),
    'services', (SELECT CASE WHEN count(*) = 0 THEN NULL ELSE jsonb_agg(CASE btrim(v) WHEN 'حلاقة' THEN 'haircut' WHEN 'تشكيل اللحية' THEN 'beardStyling' WHEN 'قص شعر سيدات' THEN 'womensHaircut' WHEN 'صبغة شعر' THEN 'hairDye' WHEN 'كيراتين' THEN 'keratin' WHEN 'مانيكير' THEN 'manicure' WHEN 'بيديكير' THEN 'pedicure' WHEN 'عناية بالبشرة' THEN 'skincare' ELSE btrim(v) END ORDER BY ord) END FROM unnest(string_to_array(p."services", ',')) WITH ORDINALITY AS s(v, ord) WHERE btrim(v) <> ''),
    'booking', to_jsonb(p."hasBooking"),
    'walkIn', to_jsonb(p."acceptsWalkIn"),
    'waitTime', to_jsonb(NULLIF(CASE btrim(p."avgWaitTime") WHEN 'لا يوجد انتظار' THEN 'none' WHEN 'أقل من 15 دقيقة' THEN 'under15' WHEN '15-30 دقيقة' THEN 'from15to30' WHEN 'أكثر من 30 دقيقة' THEN 'over30' ELSE btrim(p."avgWaitTime") END, '')),
    'priceRange', to_jsonb(NULLIF(CASE btrim(p."priceRange") WHEN 'اقتصادي (أقل من 100ج)' THEN 'budget' WHEN 'متوسط (100-250ج)' THEN 'mid' WHEN 'مرتفع (250ج+)' THEN 'premium' ELSE btrim(p."priceRange") END, ''))
)) WHERE p."type" = 'BARBERSHOP' AND p."attributes" = '{}'::jsonb;
-- GYM
UPDATE "Place" p SET "attributes" = jsonb_strip_nulls(jsonb_build_object(
    'gymType', to_jsonb(NULLIF(CASE btrim(p."gymType") WHEN 'جيم عام' THEN 'general' WHEN 'لادي جيم' THEN 'ladies' WHEN 'جيم عام ولادي' THEN 'mixed' WHEN 'CrossFit' THEN 'crossfit' WHEN 'يوغا وبيلاتيس' THEN 'yogaPilates' WHEN 'فنون قتالية' THEN 'martialArts' ELSE btrim(p."gymType") END, '')),
    'activities', (SELECT CASE WHEN count(*) = 0 THEN NULL ELSE jsonb_agg(CASE btrim(v) WHEN 'كارديو' THEN 'cardio' WHEN 'رفع أثقال' THEN 'weightlifting' WHEN 'CrossFit' THEN 'crossfit' WHEN 'يوغا' THEN 'yoga' WHEN 'بيلاتيس' THEN 'pilates' WHEN 'زومبا' THEN 'zumba' WHEN 'سباحة' THEN 'swimming' WHEN 'فنون قتالية' THEN 'martialArts' WHEN 'بوكسينج' THEN 'boxing' WHEN 'سبينينج' THEN 'spinning' ELSE btrim(v) END ORDER BY ord) END FROM unnest(string_to_array(p."activities", ',')) WITH ORDINALITY AS s(v, ord) WHERE btrim(v) <> ''),
    'personalTrainer', to_jsonb(p."hasPersonalTrainer"),
    'pool', to_jsonb(p."hasPool"),
    'sauna', to_jsonb(p."hasSauna"),
    'lockers', to_jsonb(p."hasLockers"),
    'cafeteria', to_jsonb(p."hasCafeteria"),
    'parking', to_jsonb(p."hasParking"),
    'subscriptions', (SELECT CASE WHEN count(*) = 0 THEN NULL ELSE jsonb_agg(CASE btrim(v) WHEN 'شهري' THEN 'monthly' WHEN 'ربع سنوي' THEN 'quarterly' WHEN 'نصف سنوي' THEN 'semiAnnual' WHEN 'سنوي' THEN 'annual' WHEN 'يومي' THEN 'daily' ELSE btrim(v) END ORDER BY ord) END FROM unnest(string_to_array(p."subscriptionSystems", ',')) WITH ORDINALITY AS s(v, ord) WHERE btrim(v) <> ''),
    'monthlyPrice', to_jsonb(NULLIF(CASE btrim(p."monthlyPriceRange") WHEN 'أقل من 500ج' THEN 'under500' WHEN '500-1000ج' THEN 'from500to1000' WHEN '1000-2000ج' THEN 'from1000to2000' WHEN 'أكثر من 2000ج' THEN 'over2000' ELSE btrim(p."monthlyPriceRange") END, ''))
)) WHERE p."type" = 'GYM' AND p."attributes" = '{}'::jsonb;

ALTER TABLE "Place" ALTER COLUMN "categoryId" SET NOT NULL;
ALTER TABLE "Place" ADD CONSTRAINT "Place_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Place_categoryId_idx" ON "Place"("categoryId");
CREATE INDEX "Place_attributes_idx" ON "Place" USING GIN ("attributes" jsonb_path_ops);
