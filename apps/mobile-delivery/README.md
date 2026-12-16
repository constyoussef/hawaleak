# @hawaleak/mobile-delivery

Hawaleak Delivery, the rider app. It began as the P4.0 scaffold and now has
the P7.0 rider foundations: sign-in, a password gate, availability, one active
task, an offline event queue and history, behind the `RIDERS` API flag.
Arabic-only RTL. The full plan is
[`docs/plans/delivery-plan.md`](../../docs/plans/delivery-plan.md) (requests
from businesses, independent riders, [ADR-056](../../docs/decisions/ADR-056.md));
its palette comes from its own logo ([ADR-057](../../docs/decisions/ADR-057.md)),
and the code still uses Mada until that work lands.

## Run

```bash
pnpm --filter @hawaleak/types build && pnpm --filter @hawaleak/tokens build
pnpm --filter @hawaleak/mobile-delivery dev      # Metro on port 8084
pnpm --filter @hawaleak/mobile-delivery test
pnpm --filter @hawaleak/mobile-delivery typecheck
```

## Not built yet

- Requests, offers, onboarding, documents, money, incidents and push (see the plan).
- Location, camera, notifications and background modes (P8). The config
  declares **no permissions** on purpose.
- Store listing.
- Check that `assets/` hold the Delivery logo before any store build.
- Waiting for the next native build: the splash screen (logo on the night canvas, `assets/splash.png`). It does not ship over OTA.
