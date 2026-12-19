# In-app ordering (الطلب من التطبيق): the plan

Status: **Approved 2026-12-19.** The founder approved every suggested answer to the open questions as written. Decision: [ADR-076](../decisions/ADR-076.md) (ordering track moves ahead of plan-limits; amends [ADR-060](../decisions/ADR-060.md)). Builds on [ADR-042](../decisions/ADR-042.md) / [ADR-056](../decisions/ADR-056.md) (cash first, no medicine, `BUSINESS_ORDER`), [ADR-059](../decisions/ADR-059.md) (catalog), [ADR-075](../decisions/ADR-075.md) (sign-in, phone at ordering), [ADR-062](../decisions/ADR-062.md) (account deletion), [ADR-029](../decisions/ADR-029.md) (push).

Facts about the repo carry `path:line`, checked on `origin/main` (1e443b1) on 2026-12-18. Re-check a path before building on it. Anything inferred is marked "(inferred)". Things nobody knows yet are in "Open, to decide" at the end, each with a recommended default.

---

## 1. Goal and scope

**Goal.** A customer opens a restaurant in Hawaleak, picks items from a real menu, checks out with a phone number (and an address for delivery), and pays cash. The shop sees the order in Hawaleak Business, accepts or declines it, prepares it and hands it over. Later a Hawaleak rider can carry it.

**In v1:**
- Restaurants and cafés only.
- Cash only («الدفع كاش عند الاستلام»).
- Fulfilment: **pickup** («استلام من المحل») and **delivery by the shop's own staff** («توصيل من المحل»). Hand-off to a Hawaleak rider comes at O7. *Proposed; open question 1.*
- Order now only (no scheduled orders).
- Arabic and English text through the shared strings (ADR-061).

**Not in v1:** online payment, pharmacies and every other category, per-branch menus or prices, scheduled orders, coupons and promotions, ratings of orders, chat, live rider map, plan limits (Business M4).

---

## 2. What exists today

| Area | Today | Where |
| :--- | :--- | :--- |
| Consumer menu | A photo or a link only, with «اتصل واطلب» and WhatsApp buttons. A comment marks where itemised sections will go | `apps/mobile/src/components/restaurants/MenuScreen.tsx:42-67`, `:69-73`; route `apps/mobile/src/app/place/[id]/menu.tsx` |
| Menu photo field | `Place.menuUrl` | `apps/api/prisma/schema/place.prisma:160` |
| Old `MenuItem` table | `name`, `nameAr`, `price Float`, `category String?`, `available`. No sections, no sizes, float money | `apps/api/prisma/schema/place.prisma:296-305` |
| Who reads `MenuItem` | Search only, to match words against item names | `apps/api/src/modules/places/places-discovery.service.ts:187`, `apps/api/src/modules/places/search.ts:190` |
| Old `Product` table | `price Float`, `stock Int`; unused by any service (grep found no reader) | `apps/api/prisma/schema/place.prisma:316-323` |
| Catalog tables of ADR-059 | Not built | - |
| `orders.handle` permission | In the map, given to OWNER, ADMIN, BRANCH_MANAGER, STAFF; no route uses it | `apps/api/src/modules/business/business-permissions.ts:12`, `:49-63` |
| `catalog.edit` permission | In the map (OWNER, ADMIN, BRANCH_MANAGER, EDITOR); no route uses it | `business-permissions.ts:11`, `:53-62` |
| Delivery request | `DeliveryRequest` with source `BUSINESS_ORDER` and `orderId` (no foreign key "until the table exists"), recipient fields, frozen money fields | `apps/api/prisma/schema/delivery.prisma:48-53`, `:189-259`, `:199-200` |
| Database rule for order-made requests | `source <> 'BUSINESS_ORDER' OR "orderId" IS NOT NULL`, and a business and branch are required | `apps/api/prisma/migrations/20261227120100_delivery_requests_core/migration.sql:226-229` |
| Old task source | `DeliveryTaskSource.ORDER` ("from an accepted order (P6)"), unused | `delivery.prisma:30-37` |
| Delivery fee | Always 0: no pricing rule yet (delivery phase 6) | `apps/api/src/modules/riders/delivery-requests.service.ts:78-88`, `delivery.prisma:227-235` |
| Goods cash on a request | Refused (`GOODS_CASH_NOT_ALLOWED`) until phase 6 | `delivery-requests.service.ts:113-115` |
| Shop request guards | Business ACTIVE and VERIFIED, branch ACTIVE. **No category check**, so a pharmacy could ask for a rider | `delivery-requests.service.ts:104-112` |
| Shop request rate limit | 30 a minute per client | `apps/api/src/modules/riders/business-deliveries.controller.ts:20-21` |
| Feature flag pattern | `RIDERS=on` opens the routes; anything else is off and answers 404 | `apps/api/src/modules/riders/riders-enabled.guard.ts:9` |
| Capability system | None. `Category` has no `capabilities` or `restricted` field | `apps/api/prisma/schema/category.prisma:14-38` |
| Business category | `Business.primaryCategoryId` | `apps/api/prisma/schema/business.prisma:40-41` |
| Category slugs | `pharmacy`, `restaurant`, `cafe` (seeded) | `apps/api/prisma/migrations/20261209120000_categories_as_data/migration.sql:49-52` |
| Open now | Computed from hours | `apps/api/src/modules/places/hours.ts:112` |
| Customer sign-in | Email code API exists behind `AUTH_EMAIL` (off by default). Google, Apple and the consumer sign-in sheet (passwordless parts A3 to A5) are not built | `apps/api/src/modules/auth/email/auth-email-enabled.guard.ts:7-8`, `email-auth.service.ts:52`, `:122`; `docs/plans/passwordless-auth.md` |
| Phone on the account | `User.phone` is unique and is the owners' sign-in id | `apps/api/prisma/schema/user.prisma:15` |
| Phone format | `normalizePhone` gives `+20` and 10 digits | `apps/api/src/modules/auth/phone.ts:11` |
| Account deletion | Tombstone in one transaction (ADR-062) | `apps/api/src/modules/auth/account.service.ts:105` |
| Push | None: no `PushToken` model, and no `expo-notifications` in any app's `package.json` | grep, 2026-12-18 |
| Audit | `AuditEvent` table, append-only by convention | `apps/api/prisma/schema/business.prisma:128-142` |
| Outbox for events | None in the code (grep for "outbox" finds nothing) | - |
| Global rate limit | 60 a minute | `apps/api/src/app.module.ts:38` |
| Token audiences | `app`, `admin`, `business`, `delivery` | `apps/api/src/modules/auth/jwt-payload.ts:15` |

---

## 3. User flows

### 3.1 Customer (Hawaleak app)

1. **Menu.** The restaurant's menu screen shows sections and items (name, short description, photo, price or "from" price, «خلصان» when sold out). The menu photo stays as a fallback while a shop has no items (ADR-059).
2. **Item.** Tapping an item opens a sheet: sizes (pick one), add-on groups (respecting min and max), quantity, a short note («ملاحظة»), and «أضف للطلب» with the line price.
3. **Cart.** A bar at the bottom shows the count and the total («شوف الطلب»). One cart per restaurant. Starting a cart at another restaurant asks to clear the first.
4. **Checkout.**
   - Not signed in: the sign-in sheet (ADR-075) opens, then checkout continues.
   - Pickup or delivery (only what the branch offers).
   - Delivery: an address (a map pin, a text line, a note such as the floor) and the shop's delivery fee.
   - Name and phone. The phone is remembered for next time (open question 3).
   - The summary: items, delivery fee, total, «الدفع كاش».
   - «اطلب» sends the order. The app sends an idempotency key, so a double tap makes one order.
5. **Status.** One screen with steps: «اتبعت» → «المحل قبل الطلب، بيتحضّر» (with the shop's time estimate) → «جاهز» (pickup) or «في الطريق» (delivery) → «اتسلّم». Declined, expired and cancelled show the reason and a «اتصل بالمحل» button.
6. **My orders.** A list under the You tab, with re-order later (not v1).

### 3.2 Shop (Hawaleak Business app)

1. **Settings** («استقبال الطلبات»): a switch per branch, pickup and/or delivery, the delivery fee and radius, a minimum order, a usual preparing time, and «وقف الطلبات ساعة» (pause).
2. **Inbox** («الطلبات»): new orders on top with a sound while the app is open, and a push otherwise (O6). Each order shows the items with sizes and add-ons, the note, the total, pickup or delivery, and the customer's first name. The phone and address are shown to members with `orders.handle` on that branch.
3. **Accept** («اقبل») with a time estimate (10, 20, 30, 45 minutes), or **decline** («اعتذر») with a reason: busy, item finished, closing, outside the delivery area, other. «صنف خلصان» can mark the item sold out in the same step.
4. **Ready** («جاهز»).
5. **Hand over:** pickup → «اتسلّم»; own delivery → «خرج مع الدليفري», then «اتسلّم» or «ما اتسلّمش» with a reason; Hawaleak rider (O7) → «اطلب مندوب» creates the delivery request, and the order follows the rider's steps.
6. **Cancel after accepting** with a reason, only before the order leaves the shop.

### 3.3 Rider (Hawaleak Delivery app), from O7

No new rider flow. The shop's «اطلب مندوب» creates a `DeliveryRequest` with `source = BUSINESS_ORDER` and `orderId` (delivery plan 10.1). Pickup is the branch; drop-off and recipient come from the order. The rider sees the same offer and run screens as for a manual request. Recipient data follows the delivery plan's rules (visible only from pickup to the end of the run, masked 48 hours later, delivery plan 8.9).

---

## 4. Data model

All new tables are additive (ADR-034). Money is integer piasters (1 جنيه = 100), never floats.

### 4.1 Catalog (ADR-059 subset for v1)

| Table | Key fields | Notes |
| :--- | :--- | :--- |
| `CatalogSection` | `businessId`, `nameAr`, `nameEn?`, `sort`, `active` | «سندوتشات», «مشروبات» |
| `CatalogItem` | `businessId`, `sectionId`, `kind` (PRODUCT only in v1; SERVICE later), `nameAr`, `nameEn?`, `descriptionAr?`, `descriptionEn?`, `photoKey?`, `available`, `availableChangedAt`, `active` (archived = false), `priceFromPiasters` (cache), `priceUpdatedAt`, `sort`, `version` | One menu for every branch of the business |
| `CatalogVariant` | `itemId`, `labelAr?`, `labelEn?`, `pricePiasters`, `isDefault`, `sort`, `active` | Every item has at least one variant. A one-price item has one default variant with no label. Price lives only here |
| `CatalogOptionGroup` | `itemId`, `nameAr`, `nameEn?`, `minPick`, `maxPick`, `sort` | Check: `0 <= minPick <= maxPick`, `maxPick >= 1` |
| `CatalogOption` | `groupId`, `nameAr`, `nameEn?`, `priceDeltaPiasters` (>= 0), `available`, `sort` | «جبنة +10» |

**Price log.** Every price change (variant price, option delta) writes an `AuditEvent` (`catalog.price_changed`, before and after) in the same transaction (`business.prisma:128-142`). Orders keep their own frozen prices, so disputes do not depend on the log.

**Safety caps (until Business M4):** 300 items, 40 sections, 10 option groups per item, 20 options per group, 10 variants per item. Constants in code, checked under a lock on the business row. *Open question 14.*

**Waits:** `BranchCatalogItem` (per-branch listing and price), `BlockedTerm` and `reviewStatus`, variant axes, SKU and duration.

**Old `MenuItem` and `Product`.** Left as they are in v1. Search keeps reading `MenuItem` until BL4d moves search to the catalog. *Open question 17.*

### 4.2 Shop settings

| Table | Key fields | Notes |
| :--- | :--- | :--- |
| `BusinessOrderSettings` | `businessId` (PK), `enabled`, `enabledById`, `enabledAt`, `disabledReason?` | The per-business opt-in. Only staff switch it |
| `BranchOrderSettings` | `placeId` (PK), `businessId`, `accepting`, `pausedUntil?`, `pickupEnabled`, `deliveryEnabled`, `deliveryMode` (`OWN_STAFF`, later `HAWALEAK_RIDER`), `deliveryFeePiasters`, `deliveryRadiusM`, `minOrderPiasters`, `prepMinutesDefault` | The shop controls `accepting` and the pause with `orders.handle`. The fee, radius and minimum need `business.edit` (inferred split; it could be one permission) |

### 4.3 Cart

**Client-side in v1** (stored on the phone per restaurant). The server trusts nothing in it: it reprices every line at quote and at placement. A server cart adds tables and sync for no v1 gain. *Open question 2 covers sign-in; the cart works signed out.*

### 4.4 Orders

| Table | Key fields | Notes |
| :--- | :--- | :--- |
| `Order` | `id`, `code` (short, per branch per day, e.g. «#23»), `customerUserId`, `businessId`, `placeId`, `status`, `fulfilment` (PICKUP, DELIVERY), `deliveryMode` (copied from the branch), `idempotencyKey`, `idempotencyHash`, `paymentMethod` (CASH only), `version` | The aggregate |
| | Customer contact: `contactName`, `contactPhone`, `contactMaskedAt?` | Private (section 10) |
| | Drop-off (delivery only): `dropoffLat`, `dropoffLng`, `dropoffAddressText`, `dropoffNote` | Same shape as `DeliveryRequest` (`delivery.prisma:213-217`) so O7 copies it |
| | Pickup snapshot: `pickupLabel`, `pickupPhone` | Copied at placement |
| | Money: `itemsSubtotalPiasters`, `deliveryFeePiasters`, `totalPiasters`, `pricingRuleId?` (O7) | Frozen at placement |
| | `customerNote?`, `prepMinutes?` | |
| | Times: `placedAt`, `answerBy` (auto-expire deadline), `acceptedAt`, `readyAt`, `handedOverAt`, `completedAt`, `endedAt` | |
| | End: `declineReason?`, `cancelReason?`, `cancelledByKind?`, `endNote?` | Reason codes, plus free text |
| | `deliveryRequestId?` | O7: the live delivery request |
| `OrderItem` | `orderId`, `catalogItemId` (FK, Restrict: items are archived, never deleted), `variantId`, frozen `nameAr`, `nameEn`, `variantLabel`, `unitPricePiasters` (variant + options), `quantity` (1 to 20), `lineTotalPiasters`, `note?` | Frozen copy |
| `OrderItemOption` | `orderItemId`, `optionId`, frozen `groupName`, `optionName`, `priceDeltaPiasters` | Frozen copy |
| `OrderEvent` | `orderId`, `from?`, `to`, `action`, `actorKind` (CUSTOMER, BUSINESS, ADMIN, SYSTEM, RIDER), `actorId?`, `at`, `note?`, `idempotencyKey?` | Append-only; unique `(orderId, idempotencyKey)` like `DeliveryRequestEvent` (`delivery.prisma:284-302`) |
| `User.orderPhone` (new nullable column) | Remembered checkout phone, not unique, not a sign-in id | `User.phone` is unique and is the owners' sign-in (`user.prisma:15`); writing a customer's number there could clash with an owner account. *Open question 3* |

### 4.5 Database guarantees

Partial unique indexes and checks go in migration SQL, like the delivery core (`migration.sql:226-229`).

```sql
-- One open order per customer per branch
CREATE UNIQUE INDEX order_one_open_per_customer_branch
  ON "Order" ("customerUserId", "placeId")
  WHERE status IN ('PLACED','PREPARING','READY','OUT_FOR_DELIVERY');

-- Placement idempotency
CREATE UNIQUE INDEX order_idem ON "Order" ("customerUserId", "idempotencyKey");

-- One live delivery request per order (O7)
CREATE UNIQUE INDEX delivery_request_one_live_per_order
  ON "DeliveryRequest" ("orderId")
  WHERE "orderId" IS NOT NULL AND status IN ('PENDING','OFFERING','ACTIVE');
```

| Table | Check |
| :--- | :--- |
| `Order` | `"totalPiasters" = "itemsSubtotalPiasters" + "deliveryFeePiasters"`; all three `>= 0` |
| `Order` | `fulfilment = 'PICKUP'` ⇒ `"deliveryFeePiasters" = 0` and drop-off fields null; `fulfilment = 'DELIVERY'` ⇒ `"dropoffLat"`, `"dropoffLng"` not null |
| `Order` | `"contactMaskedAt" IS NULL OR ("contactName" IS NULL AND "contactPhone" IS NULL AND "dropoffAddressText" IS NULL AND "dropoffNote" IS NULL)` |
| `OrderItem` | `quantity BETWEEN 1 AND 20`; `"lineTotalPiasters" = "unitPricePiasters" * quantity` |
| `DeliveryRequest` | Add the foreign key `orderId → Order(id)` (`delivery.prisma:199-200` waits for this table) |

---

## 5. State machine

**States.** `PLACED` → `PREPARING` → `READY` → `OUT_FOR_DELIVERY` (delivery only) → `COMPLETED`. Ends: `DECLINED`, `EXPIRED` (shop did not answer), `CANCELLED`, `NO_SHOW` (pickup never collected), `FAILED_DELIVERY`.

"Accept" moves `PLACED` straight to `PREPARING`; there is no separate ACCEPTED state.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> PLACED: customer places
  PLACED --> PREPARING: shop accepts (with time)
  PLACED --> DECLINED: shop declines (reason)
  PLACED --> EXPIRED: no answer by answerBy
  PLACED --> CANCELLED: customer cancels
  PREPARING --> READY: shop
  PREPARING --> CANCELLED: shop (reason) or staff
  READY --> COMPLETED: pickup collected
  READY --> NO_SHOW: pickup not collected
  READY --> OUT_FOR_DELIVERY: own staff leaves, or rider picks up
  READY --> CANCELLED: shop (reason) or staff
  OUT_FOR_DELIVERY --> COMPLETED: delivered
  OUT_FOR_DELIVERY --> FAILED_DELIVERY: not delivered (reason)
```

Every transition runs in one transaction: lock the order row (`SELECT … FOR UPDATE`), check the state and guards, update on `(status, version)`, write an `OrderEvent`, write an `AuditEvent` for shop and staff actions, and send pushes after commit. A repeat with the same key returns the first result. This copies the delivery pattern (delivery plan 9.2).

| # | Transition | Who | Guards | Effects | Key |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Place → PLACED | Customer (signed in, `app` audience) | `ORDERS=on`; business opted in, ACTIVE and VERIFIED; category allowed (section 11); branch ACTIVE, `accepting`, not paused, open now (`hours.ts:112`); every item active, available and of this business; option picks within min and max; quantity limits; delivery: inside the radius (straight line, ADR-050) and delivery enabled; subtotal ≥ minimum and ≤ the pilot cap; no other open order at this branch (index); abuse rules (section 9); the client's expected total equals the server's, else 409 `PRICE_CHANGED` with the new quote | Order, items and options frozen; `answerBy` = now + answer window; push and sound to the branch | `Idempotency-Key` header, unique per customer, with a body hash (same key, other body = 409 `DUPLICATE_ORDER`) |
| 2 | Accept: PLACED → PREPARING | Member with `orders.handle` on the branch | PLACED and `answerBy` not passed (checked lazily too) | `prepMinutes` set; push to customer «المحل قبل طلبك» | `(orderId, "accept")` |
| 3 | Decline: PLACED → DECLINED | Same | PLACED; reason code required | Optional: mark named items sold out in the same transaction; push to customer | `(orderId, "decline")` |
| 4 | Expire: PLACED → EXPIRED | System (job each minute, plus a lazy check on read and on accept) | `answerBy` passed | Push to customer «المحل مردّش»; counted in the shop's answer rate for staff | `(orderId, "expire")` |
| 5 | Customer cancel: PLACED → CANCELLED | The order's customer | PLACED only (proposed; open question 5) | Push and inbox update to the shop | `(orderId, "cancel")` |
| 6 | Ready: PREPARING → READY | `orders.handle` | | Pickup: push «طلبك جاهز». Delivery: none | `(orderId, "ready")` |
| 7 | Collected: READY → COMPLETED | `orders.handle` | PICKUP | `completedAt`; masking scheduled | `(orderId, "complete")` |
| 8 | Not collected: READY → NO_SHOW | `orders.handle` | PICKUP; at least 30 minutes after READY (a setting) | Counts toward the customer's no-show rule | `(orderId, "noshow")` |
| 9 | Own staff leaves: READY → OUT_FOR_DELIVERY | `orders.handle` | DELIVERY, `deliveryMode = OWN_STAFF` | Push «طلبك في الطريق» | `(orderId, "out")` |
| 10 | Own staff result: OUT_FOR_DELIVERY → COMPLETED or FAILED_DELIVERY | `orders.handle` | Reason code for failure (customer absent, refused, wrong address, unreachable) | "Customer absent" and "refused" count toward the no-show rule | `(orderId, "deliver")` |
| 11 | Ask a rider (O7) | Member with `orders.handle` and `deliveries.request` on the branch | DELIVERY, `deliveryMode = HAWALEAK_RIDER`, order PREPARING or READY; no live request for the order (index) | `DeliveryRequest` with `source = BUSINESS_ORDER`, `orderId`, recipient and drop-off from the order, fee = the order's frozen delivery fee, goods cash = subtotal only if the shop is opted in to the hand-back (delivery plan 8.6) | `(orderId, "rider", attempt)` |
| 12 | Rider picks up → OUT_FOR_DELIVERY | System, inside the delivery transaction | Request source `BUSINESS_ORDER`; task PICKED_UP | Order follows; push to customer | the delivery `clientEventId` |
| 13 | Request COMPLETED → order COMPLETED; FAILED_RETURNED → FAILED_DELIVERY | System, same transaction | | As 10 | delivery event id |
| 14 | Request CANCELLED or UNFULFILLED before pickup | System | | Order stays where it is; shop told «مفيش مندوب», can ask again, deliver itself or cancel | delivery event id |
| 15 | Shop cancel after accepting: PREPARING or READY → CANCELLED | `orders.handle` | Reason required; not after OUT_FOR_DELIVERY; a live pre-pickup delivery request is cancelled in the same transaction | Push to customer; counted in the shop's cancel rate | `(orderId, "shop-cancel")` |
| 16 | Staff cancel (any open state) | Staff with `orders.manage` | Reason required | Linked request cancelled by the delivery rules (staff may cancel at any state, delivery plan 9.2 row 18) | `(orderId, "staff-cancel")` |
| 17 | Mask contact | System (daily job) | Order ended more than N days ago (section 10); no open dispute | Null contact and address text; set `contactMaskedAt` | `(orderId, "mask")` |

Since there is no outbox (section 2), rows 12 to 14 run as a direct call from the delivery services into an `OrderDeliveryHook` inside the same transaction, only when `source = BUSINESS_ORDER`. Lock order: delivery request first, then order (inferred; must be tested so two transactions never wait on each other).

---

## 6. Pricing and fees

- **Unit price** = the chosen variant's price + the sum of the chosen options' deltas. **Line** = unit × quantity. **Subtotal** = sum of lines. All integers, no rounding.
- **Delivery fee**:
  - v1 (`OWN_STAFF`): the branch's flat `deliveryFeePiasters`, set by the shop. *Open question 7.*
  - O7 (`HAWALEAK_RIDER`): the delivery plan's pricing rule (phase 6, not built: the fee is 0 today, `delivery-requests.service.ts:78-88`). Quoted by distance at checkout.
  - Either way the fee is **frozen on the order** at placement, and O7 copies the same number into the delivery request.
- **Total** = subtotal + delivery fee. No service fee and no Hawaleak commission on orders in the pilot. *Open question 8.*
- **Quote route** (`POST /orders/quote`) returns the server's lines and totals for a cart, so the app shows real numbers before «اطلب».
- **Price changed between quote and placement:** 409 `PRICE_CHANGED` with the new quote. The app shows it and asks again. The customer is never charged a number they did not see.

---

## 7. Cancellation and refusal (approved defaults)

| Case | Default | Open question |
| :--- | :--- | :--- |
| Shop does not answer | Auto-expire after **10 minutes** | 4 |
| Customer cancels | Free, in the app, **only before the shop accepts**. After that: call the shop | 5 |
| Shop cancels after accepting | Allowed with a reason until the order leaves the shop. Counted; staff follow up with shops that do it often | 6 |
| Shop declines | Always allowed, with a reason code | - |
| Pickup not collected | Shop marks NO_SHOW after 30 minutes | 9 |
| Delivery fails | Shop (or the rider, at O7) records the reason | 9 |
| Who pays for a failed rider run (O7) | The delivery plan's Q10 rule | Delivery Q10 |

---

## 8. Notifications

| Event | To | Text rule |
| :--- | :--- | :--- |
| New order | Branch members with `orders.handle` (business app) | «طلب جديد #23» plus a sound. No name, phone, address or amount |
| Not answered after 3 minutes | Same, a second time | |
| Accepted (with time), declined, expired, ready (pickup), out for delivery, delivered, cancelled by the shop | Customer (consumer app) | No address, phone or amount (delivery plan 8.9) |
| Customer cancelled | Branch | |

**Push does not exist yet** (section 2). The delivery plan puts `PushToken` and the Expo sender in Delivery phase 2, and ADR-062 already designed the table, the route and the preferences. **Recommendation: build the shared push pieces here, at O6, once**, following ADR-062: `PushToken(userId, app, token, platform, lastSeenAt)` unique on `(app, token)`; `PUT /account/push-token`; an Expo sender with retries (ADR-029); delete tokens on sign-out, on invalid-token answers and in account deletion. Delivery phase 2 and Business M3 then only register their own app's tokens. It needs a native build of the Consumer and Business apps with a notification library (new dependency, founder approval at O6).

Before O6, the inbox polls every 15 seconds while open and plays a sound (O5). That is enough for testing, not for the pilot: **O6 comes before O8.** *Open question 13.*

Order pushes are a new notification category (`ORDERS`) in ADR-062's preference design, on by default. A shop member who is on duty cannot turn off new-order pushes (inferred, mirrors the rider rule in ADR-062).

---

## 9. Abuse controls

| Control | Default |
| :--- | :--- |
| Sign-in required to place an order | Yes (ADR-039, ADR-075). Browsing and the cart work signed out |
| One open order per customer per branch | Database index (4.5) |
| Open orders per customer overall | At most 2 |
| Rate limits | `POST /orders`: 5 a minute and 20 a day per account; quote: 30 a minute. Plus the global 60 a minute (`app.module.ts:38`) |
| Pilot cap on an order's total | 2,000 ج (a setting). *Open question 10* |
| Phone | Required, checked by `normalizePhone` (`phone.ts:11`). Not verified by SMS in v1; the shop can call before accepting. *Open question 3* |
| No-show rule | NO_SHOW, and FAILED_DELIVERY with "customer absent" or "refused", in 90 days: 2 → delivery is turned off for the customer (pickup only); 3 → ordering blocked until staff lift it. *Open question 9* |
| What the shop sees about a customer | Only "first order with you" or the count of past orders **with this shop**. No cross-shop history |
| Shop side | Answer rate, decline rate and cancel-after-accept rate per branch, for staff. Staff can switch a business off (`BusinessOrderSettings.enabled`) |
| Deleted or tombstoned accounts | Refused like every other route (`deletedAt`) |

---

## 10. Privacy

- **What we keep on an order:** the contact name and phone, the drop-off point, address text and note, items and totals.
- **Who sees contact data:** the customer; members of that branch with `orders.handle` while the order is open and for **24 hours** after it ends; staff with `orders.manage` (each view audited, like rider documents in the delivery plan 8.8). Not in pushes, lists after 24 hours, logs or analytics.
- **Masking:** a daily job nulls the contact name, phone, address text and note **30 days** after the order ends (a dispute hold can delay it). The point is kept, rounded to about 100 m, for area statistics (inferred; can be dropped). *Open question 11.*
- **Delivery requests (O7)** keep the delivery plan's stricter rule (rider sees recipient only from pickup; masked 48 hours after the run).
- **Remembered phone and address:** the phone in `User.orderPhone` (account), the last address on the phone only (not on the server) in v1.
- **Account deletion (ADR-062), added to its transaction:**
  - An order in PREPARING, READY or OUT_FOR_DELIVERY: refuse with 409 `OPEN_ORDER` ("wait until it arrives or ask the shop to cancel"). This mirrors ADR-063 for riders with an active run. *Open question 12.*
  - PLACED orders: cancelled by the system.
  - Past orders: contact data masked at once; the rows stay (the shop's sales history) linked to the tombstone.
  - `User.orderPhone` cleared; push tokens deleted.
- **Usage analytics (ADR-049)** must not record order contents linked to a person (inferred rule; order counts per place are fine).
- **Privacy page and store answers** list order data, retention and who sees it. Legal review under law 151/2020 before the pilot, together with ADR-075's review.

---

## 11. Restricted categories

- **Server-side allowlist** until the capability registry (Business M4) exists: a catalog and orders are allowed only when the business's primary category and the branch's category are `restaurant` or `cafe` (slugs from `migration.sql:50-52`).
- **Pharmacy is refused by name** as well (`CATEGORY_RESTRICTED`), so a future allowlist edit cannot open it by accident. A test covers catalog creation, order placement and the menu read route for a pharmacy.
- **Closing a gap found in this review:** the shop delivery-request create checks status, verification and branch, but not the category (`delivery-requests.service.ts:104-112`). O1 adds the pharmacy refusal there too, as the business plan 5.5 point 4 requires.
- When the registry arrives, these checks move to `Category.restricted` and capabilities, with the same tests.

---

## 12. Feature flags

| Flag | Default | Meaning |
| :--- | :--- | :--- |
| `ORDERS=on\|off` | off (unset = off) | Every order route answers 404 while off, before authentication, like `RIDERS` (`riders-enabled.guard.ts:9`). On in dev and staging; production only when the founder turns it on |
| `BusinessOrderSettings.enabled` | false | Per-business opt-in, switched by staff after talking to the shop |
| `BranchOrderSettings.accepting` | false | The shop's own switch per branch |
| Catalog routes | not behind `ORDERS` | A menu is useful without ordering (O1 and O2 can ship first) |
| Customer apps | `X-Client-Supports: orders` | Old app versions never see order buttons (pattern in `apps/api/src/common/client-supports.ts`) |

---

## 13. Admin views (web admin)

- **Orders board:** open orders by branch, oldest unanswered on top, with the answer deadline. Read-only plus staff cancel with a reason.
- **Order detail:** timeline (`OrderEvent`), items, totals; contact only by an audited "show" action.
- **Shops:** turn ordering on or off per business; see answer, decline and cancel rates.
- **Customers:** no-show count; lift a block with a reason (audited).
- **Catalog read view** per business (from O1).
- New platform permissions: `orders.view`, `orders.manage`, `catalog.view` (ADR-041: added when needed).

---

## 14. Testing and acceptance

Rules from `docs/ai/testing-policy.md`: Jest v29, mocked unit tests for logic, real-Postgres integration for anything that depends on the database.

| Layer | Tests |
| :--- | :--- |
| Database (real Postgres, in CI) | Two parallel placements by one customer at one branch: one wins; same key twice: one order; direct SQL inserts that break each index and check are refused; one live delivery request per order |
| API unit | Every row of section 5, valid and invalid; pricing table (variants, options, quantities, fee, totals); `PRICE_CHANGED`; option min and max; sold-out and archived items refused; outside the radius; closed or paused branch; pharmacy refused on catalog, order and delivery request; another business's or branch's order is 404; wrong audience 401 (extend `route-access.spec.ts`); flag off = 404 |
| Concurrency | Accept versus customer cancel at the same moment: one wins, the other gets 409; accept versus expiry job; rider pickup event versus shop cancel |
| Privacy | Contact hidden from lists after 24 hours; masking job is idempotent; account deletion with an open order is refused and with past orders masks them; push text has no personal data or amounts |
| Apps (jest-expo) | Cart maths equals the server's on fixtures; one cart per restaurant; idempotency key kept across retries; each status screen state; inbox sound and polling; RTL and English snapshots |
| Live | curl on a running API through the whole flow; two real phones (customer and shop) on dev |

**Acceptance for the pilot:**
1. A shop owner builds a menu with sections, a burger in three sizes and an add-on group, from the phone.
2. A customer sees it, adds two items with options, signs in with an email code, enters a phone and an address, and places the order. A double tap makes one order.
3. The shop hears and sees the order within seconds (push with the app closed), accepts it with 20 minutes, marks it ready and delivers with its own staff. The customer sees each step.
4. An order not answered in 10 minutes expires and the customer is told.
5. A pharmacy cannot create a catalog, receive an order or request a rider.
6. Another shop gets 404 on the order's id. A staff member sees it on the board.
7. Contact data is gone from the shop's view after 24 hours and from the database after 30 days.
8. With `ORDERS=off`, every order route is 404 and the app shows only call and WhatsApp.
9. (O7) The same order handed to a Hawaleak rider follows the rider's steps to COMPLETED.

---

## 15. Phases

Sizes: S small, M medium, L large. No dates. Order by dependency.

| Phase | What | Size | Depends on | Output you can check |
| :--- | :--- | :-: | :--- | :--- |
| **O0. Decisions** | ADR-076 approved; answers to section 16; count production `MenuItem` rows; confirm the photo upload path to reuse (`apps/api/src/modules/uploads`, to check); questions to the lawyer (order data, cash hand-back for O7) | S | - | Answered questions in this file |
| **O1. Catalog core API + owner editing** | Catalog tables and migration; `catalog.edit` routes (`/businesses/:id/catalog/…`); price log in `AuditEvent`; safety caps; category allowlist and pharmacy refusal (also on delivery requests); public `GET /places/:id/menu`; Business app menu editor (sections, items, sizes, add-ons, photo, «خلصان» switch); admin catalog read view | L | O0 | A shop builds a real menu on the phone; a pharmacy is refused |
| **O2. Consumer menu with real items** | `MenuScreen` shows sections and items at its extension point (`MenuScreen.tsx:69-73`), the item sheet with sizes and add-ons (view only while ordering is off), photo fallback; JS only (inferred: ships by OTA) | M | O1 | Customers see the real menu |
| **O3. Orders API** | Order tables and guarantees; settings tables; quote, place, customer cancel and read; shop accept, decline, ready, hand-over, cancel; expiry and masking jobs; `ORDERS` flag; per-business opt-in; abuse rules; admin board API; real-Postgres tests | L | O1 | The whole flow works by curl on dev |
| **O4. Consumer checkout and status** | Cart, checkout (sign-in sheet, phone, map pin and address), status screen, my orders, «اطلب» on the menu | M | O2, O3; passwordless A5 (the consumer sign-in sheet) and `AUTH_EMAIL` on | A customer places an order from the app |
| **O5. Business inbox** | «الطلبات» tab, new-order sound with polling, accept with time, decline with reason, ready, hand-over, cancel; «استقبال الطلبات» settings | M | O3 | A shop handles an order end to end |
| **O6. Push** | `PushToken`, `PUT /account/push-token`, Expo sender with retries, order pushes, token clean-up in account deletion; native builds of Consumer and Business with the notification library | L | O3; founder approval of the library; native builds | A shop phone in a pocket rings for a new order |
| **O7. Delivery hand-off** | `BUSINESS_ORDER` requests from an order, `orderId` foreign key, one live request per order, `OrderDeliveryHook`, «اطلب مندوب», fee from the pricing rule | M | O5; Delivery phase 6 (pricing rule, goods-cash hand-back) and the lawyer's answer on carrying the shop's cash | An order is delivered by a Hawaleak rider |
| **O8. Pilot** | 2 or 3 Faqous restaurants opted in; `ORDERS=on` in production; privacy page and store answers updated; staff on call; weekly review of answer, decline and no-show numbers | M | O4, O5, O6; legal review | Real orders, measured |

O7 can come after O8: the pilot can run with pickup and the shops' own delivery staff.

---

## 16. Decisions (approved 2026-12-19: every suggested answer)

Each has a recommended default. If the founder accepts the defaults, they become the plan.

1. **Fulfilment in v1.** Pickup only, own-staff delivery only, or both? **Default: both**, chosen per branch. Hawaleak riders at O7.
2. **Sign-in to order.** Required, or guest checkout with a phone? **Default: required** (ADR-039, ADR-075). The cart works signed out.
3. **Phone at checkout.** Verify by SMS, or not? Where is it remembered? **Default: no SMS in v1**; the shop may call. Stored on the order and remembered in a new non-unique `User.orderPhone`, not in `User.phone`.
4. **Answer window** before an order expires. **Default: 10 minutes**, with a second alert to the shop at 3 minutes.
5. **Customer cancel.** **Default: free, only before the shop accepts.** After that, call the shop.
6. **Shop cancel after accepting.** **Default: allowed with a reason until the order leaves the shop**, counted per branch for staff.
7. **Delivery fee in v1.** **Default: the shop sets one flat fee per branch** (staff may set a maximum). The Hawaleak pricing rule applies only to rider hand-off (O7).
8. **Hawaleak fee on orders.** Service fee or commission? **Default: none in the pilot.**
9. **No-show rule.** **Default: 2 in 90 days → pickup only; 3 → ordering blocked until staff lift it.** NO_SHOW is marked by the shop 30 minutes after READY.
10. **Pilot cap on order total.** **Default: 2,000 ج.** Minimum order: set by the shop, default 0.
11. **Contact data retention.** **Default: the shop sees it until 24 hours after the order ends; the database masks it after 30 days.**
12. **Account deletion with an open order.** **Default: refuse while PREPARING, READY or OUT_FOR_DELIVERY (409 `OPEN_ORDER`); cancel PLACED orders; mask past orders at once.**
13. **Push before the pilot.** **Default: yes.** O6 builds the shared push pieces once (ADR-062 design), and Delivery phase 2 and Business M3 reuse them.
14. **Catalog caps before Business M4.** **Default: 300 items, 40 sections, 10 option groups per item**; M4 limits later must be at or above what pilot shops have.
15. **Per-branch menus and prices.** **Default: wait.** One menu per business; sold-out applies to every branch.
16. **Price log.** **Default: `AuditEvent` rows in v1**; a price-history screen later.
17. **Old `MenuItem` table.** **Default: leave it.** Search keeps reading it until BL4d; no data migration. Count the production rows in O0 first.
18. **Verified business required to receive orders.** **Default: yes**, the same rule as delivery requests (`delivery-requests.service.ts:107-109`).
19. **Rider hand-off and the shop's cash (O7).** A cash-on-delivery order carried by a Hawaleak rider means the rider collects the food money for the shop (delivery plan 8.6, B-lite). **Default: O7 waits for the lawyer and Delivery phase 6;** the pilot runs with pickup and the shop's own delivery.
20. **Item photos in v1.** **Default: yes, one optional photo per item**, reusing the existing upload path (checked in O0).
