// Sentry must start before anything else is imported (it patches modules
// as they load), so main.ts imports this file first. Without SENTRY_DSN
// it does nothing: local dev and tests send no reports.
import * as Sentry from '@sentry/nestjs';
import { sentryOptions } from '@hawaleak/utils';

Sentry.init(
  sentryOptions({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV,
    // The git sha the Docker build bakes in (deploy/vps/RUNBOOK.md, "Monitoring").
    release: process.env.SENTRY_RELEASE,
  }),
);
