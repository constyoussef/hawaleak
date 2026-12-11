# @hawaleak/mobile-delivery

Hawaleak Delivery, the rider app. **P4.0 inert scaffold**: Arabic-only RTL
shell in the Mada theme. Every screen is a placeholder marked "قريباً"; it
shows no sample data and makes no network call.

## Run

```bash
pnpm --filter @hawaleak/types build && pnpm --filter @hawaleak/tokens build
pnpm --filter @hawaleak/mobile-delivery dev      # Metro on port 8084
pnpm --filter @hawaleak/mobile-delivery test
pnpm --filter @hawaleak/mobile-delivery typecheck
```

In development builds the sign-in screen has a "معاينة التطبيق (تطوير)"
link to preview the tabs; the account tab has a link back. Production builds
show only the disabled sign-in.

## Not in this scaffold

- Rider sign-in, availability, dispatch and task handling (P7).
- Location, camera, notifications and background modes (P8). The config
  declares **no permissions** on purpose.
- API access, EAS project, OTA updates, store listing.
- `assets/` are copies of the Consumer app's icon and splash; replace them
  before any store build.
