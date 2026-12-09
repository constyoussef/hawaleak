import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** Header the app sends on every request: `<native version>+<js build>`, e.g. `1.0.0+7`. */
export const APP_VERSION_HEADER = 'x-app-version';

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

/** `MIN_APP_JS_BUILD` as a non-negative integer; anything else means "no minimum". */
export function minJsBuild(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : 0;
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
 * Minimum-version gate (M1.1, ADR-034). Reads MIN_APP_JS_BUILD on every
 * request so changing the env and restarting is the only step.
 */
@Injectable()
export class AppVersionMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    // originalUrl, not req.path: Nest mounts middleware so req.path is the
    // remainder after the mount point ('/' for every route).
    const path = (req.originalUrl ?? req.url).split('?')[0];
    if (needsUpdate(path, req.headers[APP_VERSION_HEADER], minJsBuild(process.env.MIN_APP_JS_BUILD))) {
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
