# BL3.5: Lab and supermarket fields (draft for the founder)

Status: **approved 2026-12-15** by the founder (plan
[Q3](./bl-business-location.md#founder-answers-2026-12-15)); answers to the
draft's questions are at the end. The rows are
created as data in the admin once BL3 (ADR-054) ships. No release is
needed.

## Rules this draft follows

- **Universal columns stay universal.** These are not repeated as attributes: phone, WhatsApp, hours, open 24 h, delivers (`hasDelivery`), card payments (`acceptsCards`), what it offers (`offerings`), photos and location.
- **At most 3 required fields per category** (ADR-054). Fewer is better: quick-add must stay under one minute.
- **No unverifiable claims.** Accreditation, "best prices" and "results in X hours" are left out because a collector can't confirm them at the door.
- **Lists of things sold or done belong to the catalog** (ADR-040, BL4), not to attributes. These are tests with prices, and products. Until BL4 ships, the free-text `offerings` field carries them for search (e.g. "صورة دم، سكر تراكمي، وظائف كبد").
- **No availability.** Nothing here says "in stock" (ADR-040).
- Each field has a short **question to ask on site**, for the field form's help text.

Column legend: **Req** required · **Filt** filterable · **Card** shown on
card · **Srch** searchable · **Scope** `BRANCH` (default) or `BUSINESS`
(the same for every branch of the brand).

---

## 1. Medical lab (معمل تحاليل)

**Category:**

- slug `lab`
- names: معمل تحاليل / Medical lab
- plurals: معامل تحاليل / Medical labs
- icon `flask`, colour `violet`, `supportsDoctors` false
- keywords: معمل، معامل، تحاليل، تحليل، مختبر، لاب، lab، laboratory, analysis, blood test

| # | Key | Type | Label (AR / EN) | Options | Req | Filt | Card | Srch | Scope | Ask on site |
| :- | :--- | :--- | :--- | :--- | :-: | :-: | :-: | :-: | :--- | :--- |
| 1 | `homeCollection` | BOOL | سحب عينات من البيت / Home sample collection | — | ✓ | ✓ | ✓ | — | BRANCH | "بتسحبوا عينات من البيت؟" |
| 2 | `booking` | CHOICE | الحجز / Booking | `walk_in` من غير حجز / Walk-in · `phone` بالحجز بالتليفون / By phone booking · `both` الاتنين / Either | ✓ | — | — | — | BRANCH | "لازم حجز ولا أي وقت؟" |
| 3 | `resultsBy` | MULTI_CHOICE | استلام النتيجة / Results by | `in_person` من المعمل / In person · `whatsapp` واتساب / WhatsApp · `online` على الموقع أو التطبيق / Online · `email` إيميل / Email | — | ✓ | — | — | BUSINESS | "النتيجة بتتبعت إزاي؟" |
| 4 | `insurance` | BOOL | تعاقدات تأمين صحي / Health insurance contracts | — | — | ✓ | — | — | BRANCH | "عندكم تعاقدات تأمين؟" |
| 5 | `insuranceTypes` | TEXT (`maxLength` 200) | جهات التأمين / Insurance providers | — | — | — | — | ✓ | BRANCH | "مع مين؟" |
| 6 | `femaleStaffCollection` | BOOL | سحب العينات للسيدات بواسطة سيدة / Female staff for women's samples | — | — | ✓ | — | — | BRANCH | "فيه آنسة بتسحب للسيدات؟" |
| 7 | `mobilePayments` | MULTI_CHOICE | الدفع بالموبايل / Mobile payments | `wallet` محفظة (فودافون كاش وغيرها) / Mobile wallet · `instapay` إنستاباي / InstaPay | — | — | — | — | BRANCH | "ينفع الدفع فودافون كاش أو إنستاباي؟" |

**Required: 2** (home collection, booking).

**Left out on purpose:**

- *Tests offered* and *turnaround per test* go in the catalog (`SERVICE` items, BL4).
- *Accreditation (ISO)* can't be verified at the door.
- *Radiology* becomes its own category later (ADR-005 lists "labs/radiology"), because most labs here don't do imaging.

---

## 2. Supermarket (سوبر ماركت)

**Category:**

- slug `supermarket`
- names: سوبر ماركت / Supermarket
- plurals: سوبر ماركتات / Supermarkets
- icon `cart`, colour `olive`
- keywords: سوبر ماركت، سوبرماركت، ماركت، بقالة، بقال، هايبر، grocery, supermarket, market, minimarket

| # | Key | Type | Label (AR / EN) | Options | Req | Filt | Card | Srch | Scope | Ask on site |
| :- | :--- | :--- | :--- | :--- | :-: | :-: | :-: | :-: | :--- | :--- |
| 1 | `storeType` | CHOICE | نوع المحل / Store type | `grocery` بقالة / Grocery (keywords: بقال، بقالة) · `supermarket` سوبر ماركت / Supermarket · `hypermarket` هايبر ماركت / Hypermarket (keywords: هايبر) | ✓ | ✓ | ✓ | ✓ | BRANCH | (collector judges) |
| 2 | `departments` | MULTI_CHOICE | الأقسام / Departments | `produce` خضار وفاكهة / Fruit & veg (keywords: خضار، فاكهة، طماطم) · `meat` لحوم وفراخ / Meat & poultry (keywords: لحمة، فراخ، جزارة) · `dairy` ألبان وجبن / Dairy & cheese (keywords: لبن، جبنة، زبادي) · `bakery` عيش ومخبوزات / Bread & bakery (keywords: عيش، فينو) · `frozen` مجمدات / Frozen (keywords: مجمد، فراخ مجمدة) · `cleaning` منظفات / Cleaning (keywords: صابون، مسحوق) · `personal_care` عناية شخصية / Personal care (keywords: شامبو) · `baby` مستلزمات أطفال / Baby (keywords: بامبرز، حفاضات، لبن أطفال) | — | ✓ | — | ✓ | BRANCH | (collector sees) |
| 3 | `orderBy` | MULTI_CHOICE | الطلب للتوصيل / Order for delivery by | `phone` تليفون / Phone · `whatsapp` واتساب / WhatsApp · `app` تطبيق توصيل / Delivery app | — | — | — | — | BRANCH | "التوصيل بيتطلب إزاي؟" (only if it delivers) |
| 4 | `deliveryMinOrder` | NUMBER (`integer`, `min` 0, unit ج) | أقل طلب للتوصيل / Minimum delivery order | — | — | — | — | — | BRANCH | "فيه حد أدنى للطلب؟" |
| 5 | `deliveryArea` | TEXT (`maxLength` 120) | مناطق التوصيل / Delivery area | — | — | — | — | — | BRANCH | "بتوصلوا لحد فين؟" |
| 6 | `mobilePayments` | MULTI_CHOICE | الدفع بالموبايل / Mobile payments | `wallet` محفظة / Mobile wallet · `instapay` إنستاباي / InstaPay | — | — | — | — | BRANCH | "ينفع الدفع فودافون كاش أو إنستاباي؟" |

**Required: 1** (store type). Delivery itself is the universal `hasDelivery`
column, already asked for every place. Fields 3–5 only show in the form
when it is on.

**Left out on purpose:**

- *Products* go in the catalog (`PRODUCT` items, BL4).
- *Offers* are time-bound; they wait for the proposed `offers` capability (`business-platform.md` §3).
- *Store size in m²* is the same question as `storeType`, but harder to answer.

---

## 3. Mobile payments on every category

`mobilePayments` (MULTI_CHOICE: `wallet` محفظة (فودافون كاش وغيرها) /
Mobile wallet · `instapay` إنستاباي / InstaPay; optional, BRANCH, not
filterable, not searchable) is added to **every** category:

- the two new ones above
- the six existing ones: pharmacy, clinic, restaurant, cafe, barbershop, gym
- every category created later (the admin's new-category template includes it)

On existing categories it is a new optional field, a non-breaking edit
(ADR-054), so there is no schema-version bump and existing places are
unaffected.

## Founder answers (2026-12-15)

1. **One category** for بقالة, supermarket and hypermarket, distinguished by `storeType`.
2. **Keep** `femaleStaffCollection` as drafted.
3. **Mobile payments everywhere** (§3).

## Original questions

1. One category for بقالة + supermarket + hypermarket (with `storeType`), or a separate بقالة category? This draft uses **one**: people search "ماركت" and "بقالة" for the same need.
2. Keep `femaleStaffCollection` for labs? It's useful locally but sensitive to phrase. Keep, rename or drop?
3. `mobilePayments` is added to both categories here. Add it to pharmacies and restaurants too?
