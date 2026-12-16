# @hawaleak/mobile-business

Hawaleak Business: the app for business owners and their teams. It began as
the P4.0 scaffold (`docs/plans/p4-0-app-scaffolds.md`) and now has sign-in,
the business switcher, branch editing and team management (P4.1). The full
plan is [`docs/plans/business-plan.md`](../../docs/plans/business-plan.md);
the Catalog tab is still a placeholder. Expo SDK 57, expo-router, Arabic only
(RTL forced). Its palette comes from its own logo
([ADR-057](../../docs/decisions/ADR-057.md)); the code still uses Mada until
that work lands.

## Run

```bash
pnpm --filter @hawaleak/types build && pnpm --filter @hawaleak/tokens build
pnpm --filter @hawaleak/mobile-business dev   # Metro on port 8083
pnpm --filter @hawaleak/mobile-business test
pnpm --filter @hawaleak/mobile-business typecheck
```

## Not in it yet

- Catalog, shop front, registering a shop, rider requests, push (see the plan).
- A native build with push notifications (needed for rider-request alerts).
- Check that `assets/` hold the Business logo before any store build.
- Waiting for the next native build: the splash screen (logo on the night canvas, `assets/splash.png`). It does not ship over OTA.
