# @hawaleak/mobile-business

Hawaleak Business: the app for business owners and their teams. This is the
**P4.0 inert scaffold** (see `docs/plans/p4-0-app-scaffolds.md`): Expo SDK 57,
expo-router, Arabic only (RTL forced), Mada theme from `@hawaleak/tokens`.

## Run

```bash
pnpm --filter @hawaleak/types build && pnpm --filter @hawaleak/tokens build
pnpm --filter @hawaleak/mobile-business dev   # Metro on port 8083
pnpm --filter @hawaleak/mobile-business test
pnpm --filter @hawaleak/mobile-business typecheck
```

In development the sign-in screen has a "معاينة التطبيق (تطوير)" link that
opens the tab layout, and الحساب has a link back. Production builds only show
the (disabled) sign-in screen.

## Not in it yet

- No API calls, no auth, no tokens, no secure store (needs the `business`
  audience in the API, P4 proper).
- No real screens: every tab is an empty state saying "قريباً".
- No EAS project, no `updates.url`, no OTA, no permission strings (camera and
  photos arrive with the feature that needs them), nothing built or submitted.
- `eas.json` mirrors the Consumer app's profiles but is unused.
- `assets/icon.png` and `assets/splash.png` are copies of the Consumer app's;
  replace them before any store build.
