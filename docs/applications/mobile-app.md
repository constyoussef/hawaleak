# Mobile app — approved scope

> **Update 2026-12-16 ([ADR-060](../decisions/ADR-060.md)):** this page
> describes the consumer app. Owners now have Hawaleak Business and riders
> have Hawaleak Delivery (separate apps, ADR-036 and ADR-047); owner mode
> here stays until Business replaces it.

One Expo app, one store listing, three modes (ADR-014). Status:
**scope approved 2026-12-03**. Built in M1 (Dec 2026): the update screen
(M1.1), categories from data (M1.2) and areas with a switcher (M1.3),
shipped by OTA up to JS build 3.

## Consumer mode (no sign-in — ADR-008)

**In scope**
- **Area:** GPS picks the live area you are in (or the nearest); a visible
  area switcher; without location permission you pick; outside all areas:
  "حواليك لسه مش في منطقتك" + covered areas (ADR-015). Only *live* areas
  appear (ADR-016).
- **Home:** area switcher, category tiles for the area's categories, one
  time-aware card (doctors by day, pharmacies at night).
- **Category lists** with filters per category (open now, delivers, 24 h,
  specialty, …) — categories are data (ADR-005).
- **Search** (v1, extended to the new categories).
- **Place profile:** actions first (call, WhatsApp, directions), hours,
  freshness ("اتحدّث من يومين"), **no ratings** (the stored default is
  never shown), "المعلومة دي غلط؟" (ADR-017), **share** as a hawaleak.com
  link that opens the app when installed (ADR-025 paths).
- **Doctors:** specialty grid, lists, doctor profiles.
- **Saved:** favourites on the phone.
- **Usage events** with an anonymous install ID (ADR-018).

**Out of scope:** accounts, reviews, Ask Around, consumer notifications,
compare, availability, map redesign.

## Collector mode (DATA_ENTRY, app-only — ADR-024)

**In scope**
- Accounts created by the founder; each collector has **assigned areas**
  and can add places only there (ADR-004).
- **Add place:** quick add + automatic checks on submit (GPS at the door
  within ~50 m, storefront photo, phone, hours, duplicate check) and the
  category attributes (ADR-019).
- **"شغلي":** my places with status (submitted / approved / rejected with
  reason → fix and resubmit), my **re-check tasks** (call or visit;
  confirm or correct — ADR-021), **earnings this period** (ADR-020).
- Hands out claim cards **issued from the admin** (codes never pass
  through collectors' phones).

**Out of scope:** live or background location, QR, route planning,
issuing claim codes.

## Owner mode (PLACE_OWNER)

**In scope**
- Built in #18: claim card / phone sign-in, "مكاني", the open/closed-now
  toggle, hours + exceptions, contact, photos, offerings + delivery,
  clinic doctors' fees and hours.
- **Co-owners:** up to ~3 per place, each with their own card (ADR-012).
- **"زبايتك":** weekly totals — views, calls, WhatsApp, directions,
  searches that found the place (ADR-007; totals only).
- **Weekly push** with those numbers + a freshness nudge ("مواعيدك من
  30 يوم، لسه مظبوطة؟").
- Category attributes once categories are data.
- Edits go live and are logged (ADR-022).

**Out of scope:** brands, staff roles, availability, answering
customers, payments, offers/announcements.

## Native build required

Push notifications (owners) and app links for shared place URLs need
native changes, so they ship in **one new store build**; everything else
can ship by OTA.
