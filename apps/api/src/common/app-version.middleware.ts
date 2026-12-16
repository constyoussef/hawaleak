import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** Header the app sends on every request: `<native version>+<js build>`, e.g. `1.0.0+7`. */
export const APP_VERSION_HEADER = 'x-app-version';

/** Header naming the calling app (`business`, `delivery`); absent or unknown means the consumer app. */
export const CLIENT_APP_HEADER = 'x-client-app';

export type VersionedApp = 'consumer' | 'business' | 'delivery';

/** 426 Upgrade Required (not in Nest's HttpStatus enum). */
export const UPGRADE_REQUIRED = 426;

/**
 * JS build number from an `X-App-Version` value, or null when the header is
 * absent or malformed. Malformed values pass the gate: blocking on a typo
 * would lock users out with no way to recover.
 */
export function parseJsBuild(value: string | string[] | undefined): number | null {
  if (typeof value !== 'string') return null;
  const match = /^[^+\s]+\+(\d{1,9})$/.exec(value.trim());
  return match ? Number(match[1]) : null;
}

/** An env value as a non-negative integer; anything else means "no minimum". */
export function minJsBuild(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/**
 * Which app is calling, from `X-Client-App`. Anything but `business` or
 * `delivery` (no header, `admin`, a typo) is the consumer app, so the
 * consumer minimum is the default (ADR-034, additive).
 */
export function appOf(value: string | string[] | undefined): VersionedApp {
  const v = (Array.isArray(value) ? value[0] : value)?.trim().toLowerCase();
  return v === 'business' || v === 'delivery' ? v : 'consumer';
}

/**
 * The minimum JS build for one app. `MIN_APP_JS_BUILD_<APP>` wins; the old
 * `MIN_APP_JS_BUILD` is the consumer minimum when `_CONSUMER` is unset. It
 * never applies to Business or Delivery, so raising a consumer fix cannot
 * lock them out.
 */
export function minJsBuildFor(app: VersionedApp, env: NodeJS.ProcessEnv): number {
  if (app === 'business') return minJsBuild(env.MIN_APP_JS_BUILD_BUSINESS);
  if (app === 'delivery') return minJsBuild(env.MIN_APP_JS_BUILD_DELIVERY);
  const specific = env.MIN_APP_JS_BUILD_CONSUMER;
  return minJsBuild(specific !== undefined && specific !== '' ? specific : env.MIN_APP_JS_BUILD);
}

/** True when the request must be refused with 426 (ADR-034). */
export function needsUpdate(path: string, header: string | string[] | undefined, min: number): boolean {
  if (min === 0) return false;
  // The health probe must never be gated.
  if (path === '/health' || path.startsWith('/health/')) return false;
  const build = parseJsBuild(header);
  // No header: old installs from before the gate, the admin, the website.
  return build !== null && build < min;
}

/**
 * Minimum-version gate (M1.1, ADR-034). Reads the per-app minimum
 * (MIN_APP_JS_BUILD_CONSUMER/_BUSINESS/_DELIVERY, or the old
 * MIN_APP_JS_BUILD for the consumer) on every request so changing the env and restarting is the only step.
 */
@Injectable()
export class AppVersionMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    // originalUrl, not req.path: Nest mounts middleware so req.path is the
    // remainder after the mount point ('/' for every route).
    const path = (req.originalUrl ?? req.url).split('?')[0];
    if (needsUpdate(
        path,
        req.headers[APP_VERSION_HEADER],
        minJsBuildFor(appOf(req.headers[CLIENT_APP_HEADER]), process.env),
      )) {
      res.status(UPGRADE_REQUIRED).json({
        statusCode: UPGRADE_REQUIRED,
        code: 'UPDATE_REQUIRED',
        message: 'This version of the app is no longer supported. Please update.',
      });
      return;
    }
    next();
  }
}
