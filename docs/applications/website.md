# Website — approved scope

hawaleak.com as a **public SEO directory** (ADR-009), built on the
existing landing app and the same API; no web accounts. Status: **scope
approved 2026-12-03**; detailed plan pending (M4). Error reporting
(Sentry) since M1.5.

**Built so far (MD.6):** the landing page, the shared site shell (header,
footer, light/dark from the device) and the privacy page. `/explore` is a
"coming soon" page and `/about` redirects to the home page's About
section. Today the site serves `/ar` and `/en`; the URL scheme below
(Arabic at the root) arrives with the directory in M4. All pages follow
[`docs/design/`](../design/README.md).

## URLs (ADR-025)

Arabic at the root, English under `/en`, hreflang between them, readable
slugs in both (`/فاقوس/صيدليات` · `/en/faqous/pharmacies`;
`/مكان/<slug>` · `/en/place/<slug>`). Stable place slugs; renames keep
301 redirects. App share links use the same paths.

## Pages

- **Home:** what Hawaleak is, live areas, search, app store links.
- **Area:** its categories (live areas only — ADR-016).
- **Area × category list** with open-now filter — published only above a
  minimum number of real places (no thin pages).
- **Place page:** open status fetched fresh (never a stale cached
  "open"), hours, call / WhatsApp / directions, freshness,
  "المعلومة دي غلط؟", app prompt.
- **Doctor pages** and **specialty × area** pages.
- **Search results.**
- **About, privacy policy** (required by the analytics install ID and
  the stores), **terms**.

## SEO and quality

Structured data (`LocalBusiness` / `Pharmacy` / `Physician`), sitemaps
per area, canonical URLs, Open Graph previews for shared links, Core Web
Vitals, RTL-first, accessible.

## Out of scope

Web accounts, the owner dashboard (retired — ADR-010), business sign-up
forms (owners join through claim cards), blog/content marketing.
