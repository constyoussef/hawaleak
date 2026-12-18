# App flow & UX: "everything around you", simple

Status: **Agreed** (Oct 2026) for the Faqous pilot (see
[`plan-3-months-faqous.md`](./plan-3-months-faqous.md)). Approved, including
dropping the Reels tab, trending/bento off home in the pilot, and the
actions-first profile. To be built from Sprint 2.

## The problem to avoid

Apps that do many things ("super apps") fail when the home screen lists
everything at once and each service behaves differently: users can't tell
where to go, and they learn every section from scratch. The ones that work
(Careem, Grab, Google Maps' 2024 redesign) do three things:

- a **calm hub** that shows only what's relevant now
- **one consistent pattern** across services
- **fewer tabs**: Google Maps went from 5 tabs to 3

Faqous users span all ages and comfort with smartphones. Research on
lower digital literacy users says they:
- rely on recognisable pictures over text
- read slowly
- skip long text
- struggle with forms

Clarity beats minimalism.

> **Dated note, 2026-12-16 (founder), [ADR-058](../decisions/ADR-058.md).**
> Principle 3 ("one pattern everywhere") is relaxed. Each category may have
> its own purpose-built layout (a "world"), chosen by category slug, with a
> generic world for any new category. The facts and the call action stay
> consistent. The home headline is the slogan "محتاج حاجة؟ هتلاقيها حواليك."
> (replacing "محتاج إيه؟"), and the home shows **every active category**, with
> the real count in the area, not only those with places. The home, list and
> profile sketches below show the original pattern.

## Principles

1. **The app answers one question: "محتاج إيه؟" (What do you need?)**
   Home = a search box + a few big category tiles. Nothing else competes.
2. **Every core job in ≤ 3 taps.** An open pharmacy right now: tile → call
   (2). A paediatrician today: tile → specialty → call (3).
3. **One pattern everywhere.** Every category uses the same list, the same
   card and the same profile skeleton. Learn it once, use it for
   everything.

   > **Update 2026-12-16 (founder):** a category may have its own
   > purpose-built layout; restaurants are the first (the "Ember" list and
   > page, see
   > [`docs/redesign/02-design-system.md`](../redesign/02-design-system.md#11-ember-restaurants)).
   > What stays consistent: the same facts (name, open/closed and until
   > when, distance, the one key attribute, the call action) in plain
   > Egyptian Arabic, and the call action one tap away. Pharmacies, clinics
   > and the other categories keep the one shared pattern.
4. **The action is always one tap away.** Call, WhatsApp and directions sit
   on the card and at the top of the profile, in the thumb zone.
5. **Show the answer, not the data.** "فاتح · يقفل 12 ص" beats a table of
   hours. "بيكشف النهارده 5–9 م" beats a weekly schedule.
6. **Smart defaults, not settings.** Lists open filtered to what makes
   sense:
   - open now
   - on duty at night for pharmacies
   - delivers for restaurants late at night
7. **Literal and labelled.** Every icon has a word under it; icons are
   literal (a tooth for dentists, a baby for paediatrics); each category
   has its own colour, the same in the app and on the web (the tints and
   icons are listed in [`docs/design/`](../design/README.md#colour)).
8. **Plain Egyptian Arabic.** "فاتح دلوقتي", "بيوصّل", "24 ساعة",
   not formal or technical wording.
9. **No account needed to use it.** Sign-in only when it's actually needed
   (owner, staff, later reviews). No tutorial: location permission is
   asked once, with one sentence on why.
10. **Fast on a weak network.** Skeletons, cached results, no
    full-screen spinners.

## Navigation: 3 tabs (from 4, 2026-12-18)

```
┌──────────┬──────────┬──────────┐
│ الرئيسية  │  الخريطة  │   أنت    │
└──────────┴──────────┴──────────┘
```

- **الرئيسية (Home), search first:** logo and area chip, a compact search
  bar, a "turn on location" row only when location is off, a strip of
  saved places for returning users, a compact 4-column grid of every
  category (empty ones muted), "open now near you", then one context card
  (doctors by day, pharmacies at night). No slogan and no AI card on home:
  the assistant is offered on the search screen.
- **الخريطة (Map):** nearby places as clustered pins (category colour,
  grey when closed), with "open now" and category chips. Tapping a pin
  opens a floating card (call, save, directions, details). Without a
  Mapbox public token or the native module, the same places show as a list.
  Opening the map is where the app first asks for location.
- **أنت (You):** saved places on top (the full list is the `/saved`
  screen), then settings, appearance, and the **entry to owner mode and
  staff mode**. Saved left the tab bar, as Google Maps folded it into "You".
- **Search screen** (from the home bar): recent searches kept on the
  device, the assistant entry, then categories; no-results offers the
  categories instead of a dead end.
- **Location is never asked at launch.** The app reads the permission and
  asks only from the home row or the map (Apple HIG, Android permission
  guidance).

**Reels leaves the tab bar (agreed).** In a "find what you need" app it
competes with the main job, and Faqous pharmacies, clinics and restaurants
have no videos at launch. The code stays. Later, videos can appear as a
section on a place's profile or on home when places actually have them.

## Home

```
┌──────────────────────────────┐
│ حواليك          📍 فاقوس ▾   │
│ [🔍 محتاج إيه؟ دوا، دكتور، أكل…] │  ← search is the hero
├──────────────────────────────┤
│  💊        🩺        🍕       │  big tiles: icon + word,
│ صيدليات   دكاترة   مطاعم     │  one colour per category
│  🏥        ☕        ✂️        │  (later types appear as added)
│ عيادات   كافيهات   حلاقين    │
├──────────────────────────────┤
│ 🌙 صيدليات فاتحة دلوقتي: الشفاء [📞] │ ← one contextual card,
├──────────────────────────────┤      changes by time of day
│ فاتح دلوقتي حواليك           │
│ [كارت] [كارت] [كارت] →        │
└──────────────────────────────┘
```

- **Categories are the main entry.** Show only types that have data in the
  user's area: in the pilot that's pharmacies, doctors/clinics and
  restaurants.
- **"Doctors" is its own tile,** separate from clinics. People search for
  a doctor, not a building.
- **One contextual card**, time-aware like Grab's home:
  - night: pharmacies open right now (Faqous has no duty rota, so this
    is computed from hours, not a schedule)
  - morning: doctors seeing patients today

  Never a stack of banners.
- No reels, no trending carousel, no bento in the pilot: they compete with
  the categories.

## Category list: one pattern for all types

```
┌──────────────────────────────┐
│ ← صيدليات                     │
│ [فاتح دلوقتي ✓] [24 ساعة] [بيوصّل]           │ chips, defaults on
│                    قائمة | خريطة │
├──────────────────────────────┤
│ 💊 صيدلية الشفاء              │
│ ● فاتح · يقفل 2 ص · 350 م      │ ← status line: answer first
│ 24 ساعة · بيوصّل        [📞]   │ ← key attribute + call
├──────────────────────────────┤
│ 💊 صيدلية النور               │
│ ○ مقفول · يفتح 9 ص · 600 م     │ closed ones sink, dimmed
└──────────────────────────────┘
```

**Card = 4 facts + 1 action, always in the same places:**
1. name
2. open/closed + until when
3. distance
4. the one attribute that matters for this type (24 h / specialty /
   delivers)
5. the call button

Only the chips and that one attribute change per type.

> **Update 2026-12-16 (founder):** restaurants no longer use this list.
> Their list has a "نفسك في إيه النهارده؟" headline, search, cuisine tiles
> (from the category's `cuisine` field), the same chips, one featured open
> restaurant with a photo (never repeated below), and a 2-column grid of
> photo cards. The card still carries the facts above (name, status,
> distance) plus the meal-price band, and the call button; no rating.

**Per type:**
- **Pharmacies:** chips فاتح دلوقتي · 24 ساعة · بيوصّل.
- **Doctors:** a specialty grid first (literal icons: أسنان 🦷, أطفال 👶,
  عيون 👁, باطنة, نسا…), then doctors with "بيكشف النهارده 5–9 م ·
  الكشف 200ج".
- **Restaurants:** chips فاتح · بيوصّل · نوع الأكل. At night, بيوصّل is on
  by default.

## Place profile: one skeleton for all types

```
┌──────────────────────────────┐
│ [صورة الواجهة]          ← ♡  │
│ صيدلية الشفاء                 │
│ ● فاتح دلوقتي · يقفل 2 ص       │
│ ┌────┐┌──────┐┌──────┐       │ ← actions first,
│ │📞 اتصال││💬 واتساب││🧭 الطريق│ big, thumb zone
│ └────┘└──────┘└──────┘       │
├──────────────────────────────┤
│ section per type:             │
│  pharmacy → services, delivery │
│  clinic   → doctors + times    │
│  restaurant → menu photo, delivery │
├──────────────────────────────┤
│ المواعيد (today highlighted) ▾ │
│ العنوان + خريطة صغيرة          │
│ آخر تحديث: من يومين ✓          │ ← freshness = trust
└──────────────────────────────┘
```

- This replaces today's full-bleed "media" place screen, which suits
  reels/photos but hides the actions people need. That style stays for
  places with good photos or video.
- **Update 2026-12-16 (founder):** the restaurant profile is its own
  layout (full-bleed hero, a glass panel with cuisine, status and price
  band, the menu as the main section, and a floating call / WhatsApp /
  directions bar). The facts, the call action and the "last updated" line
  are the same as for every other type.
- A doctor gets a mini-profile: specialty, title, fee, schedule, and the
  clinic(s) they work at.

## Search

As in [`search.md`](./search.md), with the pilot defaults:
- **The type is inferred:** "بنادول" → pharmacies; "دكتور أسنان" → dentists;
  "بيتزا" → restaurants.
- **Results are grouped** (places · doctors · "places that offer it").
- The **فاتح دلوقتي** chip is on by default.

## Owner mode and staff mode (inside the same app)

Neither appears in the consumer navigation. Both are entered from
**حسابي** after signing in, and both are focused tools with big buttons.

**Owner ("مكاني"):**

```
┌──────────────────────────────┐
│ صيدلية الشفاء      ● فاتح     │
│ [ أنا فاتح / أنا مقفول دلوقتي ] │ ← one big toggle
│ ⏰ المواعيد      ›             │
│ 📞 الأرقام      ›             │
│ 🖼 الصور        ›             │
│ 🌙 النوبتجيات   ›  (pharmacy)  │
│ 🩺 الدكاترة     ›  (clinic)    │
│ 👁 اتشاف 120 مرة · 📞 18 اتصال  │ ← why it's worth updating
└──────────────────────────────┘
```

**Staff ("إضافة سريعة"):**
- a single-screen form, top to bottom:
  - type (big tiles)
  - 📍 use my location
  - 📷 storefront
  - name
  - phones
  - hours (preset: "كل يوم من … لـ …" + exceptions)
  - delivers?
  - save
- "My entries today" list to fix mistakes.
- Target: **under 1 minute per place.**

## How we'll know it's simple: test, don't guess

Before the beta and after each major screen, run quick tests with **5
people from Faqous** (mixed ages and phone comfort). Five users find most
usability problems.

Tasks:
1. Find a pharmacy that's open right now and call it.
2. Find a paediatrician seeing patients today.
3. Find a restaurant that delivers right now.
4. *(owner)* Change today's closing time.

Measure success without help, time taken, and where they hesitated. A task
that fails for 2+ of 5 people gets redesigned before building further.

## Sources

- [Google Maps' redesign: fewer tabs, sheets — 9to5Google](https://9to5google.com/2025/01/21/google-maps-redesign-sheets/) · [Yahoo/Engadget overview](https://ca.news.yahoo.com/google-maps-big-redesign-looks-211658630.html)
- [Designing a super app for 50M users — Careem](https://engineering.careem.com/posts/designing-a-super-app-experience-for-50-million-users-a-case-study-by-koos) · [Super app UI principles — ProCreator](https://procreator.design/blog/super-app-ui-principles-from-top-global-app/)
- [Bottom navigation rules — Smashing Magazine](https://smashingmagazine.com/2016/11/the-golden-rules-of-mobile-navigation-design) · [Bottom tab bar best practices — UX Planet](https://uxplanet.org/bottom-tab-bar-navigation-design-best-practices-48d46a3b0c36)
- [Inclusive design for emerging-market users — Making Sense](https://makingsense.com/blog/post/inclusive-design-app-case-study-for-farmers-in-emerging-markets) · [Designing for today's behaviours — UX Magazine](https://uxmag.com/articles/designing-for-todays-behaviors-and-tomorrows-potential) · [Helping low-literate users navigate UIs — Microsoft Research](https://www.microsoft.com/en-us/research/?p=287)
