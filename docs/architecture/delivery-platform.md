# Delivery platform

Status: **architecture track, 2026-12-10. FUTURE**: nothing for ordering,
dispatch or riders exists in the repository. Decision: ADR-042 (customers
order in the app, cash on delivery first, Hawaleak riders deliver). It
replaces the "no delivery operations" guardrail; the "no medicine sales"
guardrail stays. Labels: **EXISTING**, **PROPOSED**, **FUTURE**,
**UNKNOWN**.

Related: [ecosystem overview](../product/ecosystem-overview.md) ·
[identity and access](./identity-access.md) ·
[backend domain architecture](./backend-domain-architecture.md) ·
[security and governance](./security-and-governance.md) ·
[mobile ecosystem](./mobile-ecosystem.md)

## 1. Building blocks that exist today

**EXISTING** pieces the delivery platform can reuse:

- Places with coordinates and areas (`Place.lat/lng`, `Area` centre +
  radius).
- Phone-normalisation code (`apps/api/src/modules/auth/phone.ts`).
- Presigned image uploads to R2 (`POST /uploads/presign`, images only,
  5-minute URLs). Proof photos can use the same pattern in a private
  bucket.
- Push notifications: planned in roadmap M5 (ADR-029), **not built**.
- Background jobs: planned in-process scheduler (ADR-028), **not built**.

## 2. Domain boundaries (PROPOSED)

```mermaid
flowchart LR
  O[Ordering<br/>Order, OrderItem, OrderStatus] -->|OrderReadyForDelivery| T[Delivery tasks<br/>DeliveryTask, StatusHistory]
  T --> DSP[Dispatch<br/>offers, assignment rules]
  DSP --> A[Assignments<br/>DeliveryAssignment]
  R[Riders<br/>RiderProfile, verification, availability] --> DSP
  A --> P[Proof of delivery<br/>DeliveryProof]
  A --> L[Location events<br/>RiderLocation, short retention]
  T -->|DeliveryCompleted / Failed| O
  A --> E[Earnings & settlement<br/>FUTURE]
```

| Module | Owns | Talks to |
| :--- | :--- | :--- |
| **Ordering** | `Order`, `OrderItem` (price copied from catalog at order time), order status | Catalog (reads), Delivery tasks (emits events) |
| **Riders** | `RiderProfile`, verification documents, status, availability (online/offline, shift) | Identity |
| **Delivery tasks** | `DeliveryTask` (pickup = branch, drop-off = customer address, cash to collect), `DeliveryStatusHistory` | Ordering, Dispatch |
| **Dispatch** | Assignment rules, offers to riders, timeouts | Riders, Delivery tasks |
| **Assignments** | `DeliveryAssignment` (task ↔ rider, accepted/declined/released) | Dispatch, Proof, Location |
| **Proof** | `DeliveryProof` (photo and/or customer code, time, location) | Assignments |
| **Location** | Rider position while on an active task | Assignments |
| **Earnings** | Per-task earnings, cash collected vs settled | **FUTURE**, needs the rider pay decision (UNKNOWN) |

Delivery never reads the catalog or orders' tables directly; it receives
what it needs in the task (ADR-044).

## 3. Order to delivery flow

```mermaid
sequenceDiagram
  participant C as Customer
  participant ORD as Ordering
  participant B as Business
  participant DT as Delivery tasks
  participant DSP as Dispatch
  participant R as Rider
  C->>ORD: place order (signed in, address, cash)
  ORD->>B: new order
  B->>ORD: accept (prep time)
  ORD->>DT: create task (idempotency key = order id)
  DT->>DSP: dispatch
  DSP->>R: offer (timeout 45 s, then next rider)
  R->>DSP: accept
  R->>DT: arrived at pickup → picked up
  R->>DT: arrived → delivered (proof, cash collected)
  DT->>ORD: delivered → order completed
```

## 4. Delivery state machine

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> SEARCHING_RIDER
  SEARCHING_RIDER --> ASSIGNED: rider accepts
  SEARCHING_RIDER --> UNASSIGNABLE: no rider in time
  ASSIGNED --> SEARCHING_RIDER: rider releases (before pickup)
  ASSIGNED --> AT_PICKUP
  AT_PICKUP --> PICKED_UP
  PICKED_UP --> AT_DROPOFF
  AT_DROPOFF --> DELIVERED: proof accepted
  AT_DROPOFF --> FAILED: customer absent / refused
  FAILED --> RETURNED: item returned to branch
  CREATED --> CANCELLED: order cancelled
  SEARCHING_RIDER --> CANCELLED
  ASSIGNED --> CANCELLED: business/admin cancels (rider notified)
```

Rules:

- Only the **assigned rider** moves `ASSIGNED → … → DELIVERED/FAILED`,
  and only along these arrows. The API rejects anything else.
- `CANCELLED` after `PICKED_UP` needs an admin, with a reason.
- **UNKNOWN:** who pays for a refused cash order.
- Every transition writes a `DeliveryStatusHistory` row: status, time,
  rider, location (if on shift) and the client's event id.

## 5. Minimum API contracts before the Rider app

The Rider app is built only against these, with versioned DTOs in
`@hawaleak/types` (`rider.ts`, `RIDER_API_VERSION = 1`). Status per endpoint:
**EXISTING** (P7.0.2/P7.0.3), **FUTURE** (the rest, needs orders and dispatch):

| Endpoint | Purpose |
| :--- | :--- |
| `POST /rider/auth/login`, `POST /rider/auth/password` | **EXISTING** (P7.0.2): phone + password sign-in (audience `delivery`), first-sign-in password change. OTP is **FUTURE** (Q6) |
| `GET /rider/me` | **EXISTING**: profile and availability (verification, shift: **FUTURE**) |
| `PUT /rider/me/availability` | **EXISTING**: go online/offline; allowed with an active task |
| `GET /rider/offers` | **FUTURE** |
| `POST /rider/offers/:id/accept` / `decline` | **FUTURE**: idempotent by offer id |
| `GET /rider/tasks/active`, `GET /rider/tasks/:id` | **EXISTING**: assigned tasks only; others 404 |
| `POST /rider/tasks/:id/events` | **EXISTING**: `{ type, clientEventId, deviceAt, reason? }`; types AT_PICKUP, PICKED_UP, AT_DROPOFF, DELIVERED, FAILED (reason required, only from AT_DROPOFF). `location` is **FUTURE** |
| `POST /rider/tasks/:id/proof` | **FUTURE**: proof photo key + customer code |
| `POST /rider/location` | **FUTURE**: batched positions while on an active task |
| `GET /rider/history` | **EXISTING**: finished tasks, paginated (earnings **FUTURE**) |
| `/platform/riders/*`, `/platform/delivery/tasks/*` (admin) | **EXISTING** (P7.0.4): create, activate, suspend, reset riders; create, assign, cancel, mark returned, list and history of admin tasks. Manual only. Offers, timeouts, UNASSIGNABLE automation: **FUTURE** |

## 6. Offline behaviour, retries and idempotency

**EXISTING** for status events (P7.0.3): the unique `(taskId, clientEventId)`
returns the first outcome, and a rejected event is stored `flagged` with a 409.

- Riders lose signal. The app queues status events locally, each with
  its `clientEventId` and the device time, and sends them in order when
  back online.
- The server applies an event only if it's a valid next state.
  Duplicates (same `clientEventId`) return the same result. Out-of-order
  or stale events are kept in history and flagged, but not applied.
- Order creation uses an idempotency key from the client, so a double tap
  doesn't create two orders. Task creation is keyed by order id.
- Dispatch offers expire on the server. A late "accept" after expiry
  returns a conflict.

## 7. Location privacy

- Location is collected **only while a rider is on an active task**, never
  in the background otherwise. The Android/iOS permission text says so.
- Positions are kept 30 days for disputes, then deleted. Aggregated
  statistics without rider identity may be kept (**PROPOSED** retention).
- Customers see a rider's position only between pickup and delivery of
  **their** order. Businesses see it only for their orders.
- No location history is shown to anyone but ADMIN, and only for a
  dispute.

## 8. Proof-of-delivery security

- Proof is a **customer code** (4 digits shown in the customer's app) plus
  an optional photo. The code is checked on the server.
- Proof photos go to a private bucket via presigned upload. They are
  never public, and are deleted 90 days after delivery (**PROPOSED**).
- The proof location must be near the drop-off; a mismatch is flagged.
  As with crowd reports, the client's GPS isn't trusted alone.

## 9. Notifications

Expo Push (ADR-029, M5) for: new offer (rider), order status (customer),
new order and rider arriving (business). Push text carries no address or
phone number. Details load in the app after it opens.

## 10. Operational audit

Every dispatch decision, manual reassignment, cancellation and cash
settlement is logged with actor and reason. ADMIN tools for delivery ops:
manual assignment, cancellation and the task list with history are
**EXISTING** (P7.0.4, super admin, behind `RIDERS`); a live task board is **FUTURE**.

## Open questions

Rider employment and pay (employees or freelancers); delivery zones and
fees; who settles cash and how; refused-order rules; when online payment
arrives and with which provider; rider verification documents and their
retention. These are tracked in the
[roadmap](../plans/mobile-ecosystem-roadmap.md#open-questions).
