# Market & competition

Desk research from public sources (October 2026); no user interviews or
surveys yet. Treat market-size figures as indicative: they come from
research firms with differing methods.

## Market

- **Online population:** about 98 million internet users in Egypt at the
  end of 2025 (82.7% penetration), and 92.6 million mobile-internet
  subscriptions.
- **Out-of-home habit:** coffee shops alone were valued at about
  USD 1.8 bn in 2025, and independent cafés are the largest and
  fastest-growing segment.
- **Density:** Greater Cairo has 20+ million residents, many moving
  between new cities (New Cairo, Sheikh Zayed, 6th of October) where
  newcomers don't know local places.
- **Pharmacies:** medicine shortages peaked at about 1,000 items and
  eased to about 500. "Which pharmacy has it?" is a real, recurring pain.

## Competitors

| Player | What it does | Overlap | Where Hawaleak differs |
| :--- | :--- | :--- | :--- |
| **Google Maps** | Places, hours, reviews, popular times | High (default habit) | Search by need/offering, owner-maintained hours, Ask around, compare, Arabic-first. Google's own docs say live busyness is missing or inaccurate when too few users opt in, or places are close together |
| **Facebook groups / Marketplace** | People ask "where can I find…"; peer-to-peer selling | High for UC2 | Structured, searchable answers from places themselves instead of buried posts |
| **Yellow Pages Egypt** | Business directory | Medium | Mobile-first, open now, offerings, reviews |
| **Talabat / elmenus** | Food delivery, menus, reviews | High for UC1 | Not limited to food or paying listings; direct call/WhatsApp to small places; link out rather than compete on delivery |
| **YourSpot** | Venue discovery and booking (cafés, restaurants, activities), "real-time crowd", cashback | Medium | Booking-led; Hawaleak is search-led across all needs (pharmacy, services, compare) |
| **Zabatnee** | Restaurant and activity reservations | Low | Booking only |
| **Hype** | Social hangouts, venue discovery, rewards | Low | Social planning, not local search |
| **RAWQ** | Arabic-first café/lounge discovery, check-ins, XP, rewards | Medium (cafés) | Narrower vertical; new, few ratings |
| **Vezeeta / Chefaa / Yodawy** | Pharmacy search, ordering, delivery | High for UC4 | Hawaleak only asks nearby pharmacies about availability; no sales |
| **Densiflow, CafeRadar** (outside Egypt) | Live crowd levels for cafés | Low (not in Egypt) | Shows the crowd idea has traction elsewhere |

## Strengths

1. **One search for everything local:** no incumbent covers venues,
   products, services and medicine availability together.
2. **Search by need + Ask around** turns the Facebook-group behaviour into
   a structured product.
3. **Structured attributes already exist** (per-type fields), so compare is
   cheap to build and hard for Google to match.
4. **Owner participation** gives fresher hours and answers than scraped or
   crowd-only data.
5. **Arabic-first, RTL-native**, with Egyptian spelling and transliteration
   handled.
6. **Verified contributions** (geofence, Wi-Fi, QR) make the crowd data
   more trustworthy than gamified check-ins.

## Weaknesses & risks

1. **Cold start:** a search engine with thin data is useless. Every
   feature depends on coverage and freshness in the user's area.
   *Mitigation:* launch narrow (one area), seed with data entry, onboard
   owners early.
2. **Scope creep:** six place types and many features can mean everything
   half-done. *Mitigation:* the phased [`roadmap.md`](./roadmap.md); one
   launch wedge.
3. **Google Maps habit.** *Mitigation:* win on what Google can't do (search
   by need, Ask around, compare, accurate owner hours), not on maps.
4. **Owner adoption:** owners must see value (customers, questions,
   insights) or the data goes stale.
5. **Gamification abuse:** the history of check-in apps shows fake
   check-ins chasing badges and points. *Mitigation:* server-side
   verification and rate limits (already rules).
6. **Monetisation unproven:** owner subscriptions and promoted listings
   need validation with real owners.

### Risks

- **Regulatory (pharmacy):** the Pharmacists Syndicate opposes medicine
  sales via apps and social media. Hawaleak stays availability-only, with
  no sales or prescriptions, and needs legal review before launch.
- **Data trust:** wrong hours or fake places destroy trust. Demo data must
  be removed as real data lands, and freshness must be visible.

## Sources

- [Digital 2025: Egypt — DataReportal](https://datareportal.com/reports/digital-2025-egypt)
- [Egypt's mobile internet users hit 92.6 mln — Zawya](https://www.zawya.com/en/business/technology-and-telecom/egypts-mobile-internet-users-hit-926mln-in-december-2025-idsc-hwrcfjnz)
- [Coffee shops market — Egypt (Deep Market Insights)](https://deepmarketinsights.com/vista/insights/coffee-shops-market/egypt)
- [Value-focused cafés calling the shots in Egypt — World Coffee Portal](https://www.worldcoffeeportal.com/analysis/value-focused-cafes-calling-the-shots-in-egypt/)
- [Egypt drug shortage crisis — Ahram Online](https://english.ahram.org.eg/News/530363.aspx)
- [Google: popular times and live busyness](https://blog.google/products/maps/maps101-popular-times-and-live-busyness-information/)
- [Google Maps Help: busy areas](https://support.google.com/maps/answer/11323117?hl=en)
- [Facebook Marketplace launches in Egypt — CairoScene](https://cairoscene.com/Buzz/facebook-marketplace-egypt)
- [YourSpot](https://yourspot.app/en/) · [elmenus](https://play.google.com/store/apps/details?id=com.elmenus.app) · [Zabatnee — Cairo 360](https://www.cairo360.com/?p=1671558) · [Hype](https://liners.com/hype) · [RAWQ](https://apps.apple.com/us/app/rawq-caf%C3%A9s-lounges-more/id6783500984)
- [Vezeeta](https://apps.apple.com/eg/app/vezeeta-doctors-pharmacy/id1010281314) · [Chefaa](https://chefaa.com/eg-en/about-us) · [Yodawy](https://play.google.com/store/apps/details?id=com.medex.yodawy&hl=en&gl=US)
- [Densiflow](https://apps.apple.com/us/app/densiflow-crowd-tracker/id6744536302) · [CafeRadar](https://caferadar.app/)
- [E-pharmacy apps in Egypt threatened with closure](https://healthcarebusinessclub.com/articles/news-and-event/news/e-pharmacy-apps-in-egypt-are-threatened-with-closure/) · [Pharmacists Syndicate vs 3elagi — Enterprise](https://enterprise.press/?p=115407) · [The issue with e-pharmacy in Egypt — Wamda](https://www.wamda.com/2022/01/issue-e-pharmacy-egypt)
- [Foursquare's crowdsourcing turnaround — Harvard D3](https://d3.harvard.edu/platform-digit/submission/foursquare-using-crowdsourcing-to-fuel-a-turnaround/index.html) · ["Will Check-in for Badges" — ICWSM](https://ojs.aaai.org/index.php/ICWSM/article/view/14718)
