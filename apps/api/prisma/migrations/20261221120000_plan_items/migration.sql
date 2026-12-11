-- CreateEnum
CREATE TYPE "PlanSection" AS ENUM ('FIELD', 'OWNERS', 'BETA', 'QUALITY', 'RESEARCH', 'REVIEW', 'SETUP', 'BUSINESS');

-- CreateEnum
CREATE TYPE "PlanItemStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'DONE');

-- CreateEnum
CREATE TYPE "PlanMetric" AS ENUM ('PLACES_COLLECTED', 'VERIFIED_HOURS_PHONE_PCT', 'CLAIMED_PCT', 'BETA_INSTALLS', 'ADDED_THIS_WEEK');

-- CreateTable
CREATE TABLE "PlanItem" (
    "id" TEXT NOT NULL,
    "section" "PlanSection" NOT NULL,
    "titleAr" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "owner" TEXT,
    "dueDate" DATE,
    "status" "PlanItemStatus" NOT NULL DEFAULT 'TODO',
    "note" TEXT,
    "metric" "PlanMetric",
    "sortOrder" INTEGER NOT NULL,
    "doneAt" TIMESTAMP(3),
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlanItem_section_sortOrder_idx" ON "PlanItem"("section", "sortOrder");

-- AddForeignKey
ALTER TABLE "PlanItem" ADD CONSTRAINT "PlanItem_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Starting items of the plan checklist (idempotent; edited rows are never overwritten).
INSERT INTO "PlanItem" ("id", "section", "titleAr", "titleEn", "owner", "dueDate", "status", "metric", "sortOrder", "updatedAt") VALUES
    ('plan_field_collect', 'FIELD', 'اجمع كل الصيدليات والعيادات والدكاترة والمطاعم في فاقوس', 'Collect every pharmacy, clinic with doctors, and restaurant in Faqous', 'Founder', DATE '2026-12-30', 'TODO', 'PLACES_COLLECTED', 10, CURRENT_TIMESTAMP),
    ('plan_field_days', 'FIELD', 'أيام ميدانية ثابتة كل أسبوع بهدف عدد أماكن', 'Fixed field days each week with a target count', 'Founder', DATE '2026-12-30', 'TODO', 'ADDED_THIS_WEEK', 20, CURRENT_TIMESTAMP),
    ('plan_quality_verified', 'QUALITY', 'مواعيد وتليفون متأكد منهم لـ ٩٥٪ من الأماكن', 'Verified hours and phone for ≥95% of places', 'Founder', DATE '2026-12-30', 'TODO', 'VERIFIED_HOURS_PHONE_PCT', 30, CURRENT_TIMESTAMP),
    ('plan_quality_phone_sample', 'QUALITY', 'عينة تليفونات أسبوعية للتأكد من المواعيد (≥٩٥٪ صح)', 'Weekly phone sample to check hours accuracy (≥95%)', 'Founder', DATE '2026-12-30', 'TODO', NULL, 40, CURRENT_TIMESTAMP),
    ('plan_owners_cards', 'OWNERS', 'اطبع كروت التفعيل ووزعها في الزيارات', 'Print claim cards and hand them out on visits', 'Founder', DATE '2026-12-30', 'TODO', NULL, 50, CURRENT_TIMESTAMP),
    ('plan_owners_claimed', 'OWNERS', '٣٠٪ من الأماكن يستلمها أصحابها', '≥30% of places claimed by owners', 'Founder', DATE '2026-12-30', 'TODO', 'CLAIMED_PCT', 60, CURRENT_TIMESTAMP),
    ('plan_beta_testflight', 'BETA', 'TestFlight: ضيف بيلد ٦ للمجموعة الخارجية وجاوب أسئلة المراجعة', 'TestFlight: add build 6 to the external group and answer beta review', 'Founder', DATE '2026-12-17', 'TODO', NULL, 70, CURRENT_TIMESTAMP),
    ('plan_beta_android', 'BETA', 'أندرويد: APK أو Play internal testing', 'Android: APK or Play internal testing', 'Founder', DATE '2026-12-17', 'TODO', NULL, 80, CURRENT_TIMESTAMP),
    ('plan_beta_whatsapp', 'BETA', 'جروب واتساب للملاحظات', 'WhatsApp feedback group', 'Founder', DATE '2026-12-17', 'TODO', NULL, 90, CURRENT_TIMESTAMP),
    ('plan_beta_users', 'BETA', '٥٠–١٠٠ مستخدم في البيتا', '50–100 beta users', 'Founder', DATE '2026-12-30', 'TODO', 'BETA_INSTALLS', 100, CURRENT_TIMESTAMP),
    ('plan_quality_android', 'QUALITY', 'فحص أندرويد على موبايل حقيقي (RTL، الخطوط، الموقع، الاتصال)', 'Android check on a real phone (RTL, fonts, location, calling)', 'Founder', DATE '2026-12-17', 'TODO', NULL, 110, CURRENT_TIMESTAMP),
    ('plan_research_usability', 'RESEARCH', 'اختبار الاستخدام مع ٥ أشخاص على التصميم الجديد', '5-person usability test on the new UI', 'Founder', DATE '2026-12-24', 'TODO', NULL, 120, CURRENT_TIMESTAMP),
    ('plan_research_weekly', 'RESEARCH', 'كلم ٣ مستخدمين أو أصحاب أماكن كل أسبوع', 'Talk to ≥3 users or owners every week', 'Founder', DATE '2026-12-30', 'TODO', NULL, 130, CURRENT_TIMESTAMP),
    ('plan_review_week13', 'REVIEW', 'مراجعة الأسبوع ١٣: قارن بالأهداف', 'Week 13 review: compare against targets', 'Founder', DATE '2027-01-07', 'TODO', NULL, 140, CURRENT_TIMESTAMP),
    ('plan_review_launch', 'REVIEW', 'حدد ميعاد الإطلاق (قبل رمضان) والخطة الجاية', 'Decide launch date (before Ramadan) and the next plan', 'Founder', DATE '2027-01-07', 'TODO', NULL, 150, CURRENT_TIMESTAMP),
    ('plan_setup_cd_secrets', 'SETUP', 'أسرار CD في GitHub (SSH_HOST, SSH_USER, SSH_KEY, TARGET_DIR)', 'CD secrets in GitHub (SSH_HOST, SSH_USER, SSH_KEY, TARGET_DIR)', 'Founder', DATE '2026-12-17', 'TODO', NULL, 160, CURRENT_TIMESTAMP),
    ('plan_setup_play_key', 'SETUP', 'مفتاح Google Play service account لـ eas submit (اختياري)', 'Google Play service account key for eas submit (optional)', 'Founder', NULL, 'TODO', NULL, 170, CURRENT_TIMESTAMP),
    ('plan_setup_xcode27', 'SETUP', 'بناء iOS بـ Xcode 27 قبل أبريل ٢٠٢٧', 'Build iOS with Xcode 27 before April 2027', 'Founder', DATE '2027-03-31', 'TODO', NULL, 180, CURRENT_TIMESTAMP),
    ('plan_business_p17_cleanup', 'BUSINESS', 'P1.7: التنظيف النهائي (الطلب #64) بعد ١٧ ديسمبر، مع فرع Neon قبلها', 'P1.7 cleanup (PR #64) after Dec 17, with a Neon branch first', 'Founder', DATE '2026-12-24', 'TODO', NULL, 190, CURRENT_TIMESTAMP),
    ('plan_business_online_claims', 'BUSINESS', 'قرار تشغيل المطالبات عبر الإنترنت (ONLINE_CLAIMS=on)', 'Decide whether to turn on online claims (ONLINE_CLAIMS=on)', 'Founder', DATE '2027-01-07', 'TODO', NULL, 200, CURRENT_TIMESTAMP),
    ('plan_business_p3_plan', 'BUSINESS', 'P3 القدرات والكتالوج: خطة تفصيلية للمراجعة', 'P3 capabilities and catalog: detailed plan for review', 'Founder', DATE '2027-01-07', 'TODO', NULL, 210, CURRENT_TIMESTAMP),
    ('plan_business_p4_store', 'BUSINESS', 'P4 تطبيق Hawaleak Business: تحديد اسم المتجر ومعرّف الحزمة', 'P4 Hawaleak Business app: decide store name and bundle id', 'Founder', DATE '2027-01-07', 'TODO', NULL, 220, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
