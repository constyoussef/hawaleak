import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

/**
 * Capabilities a client declares (`X-Client-Supports: categories,…`).
 *
 * `categories` (M1.2): the client renders places from categories added as
 * data (no legacy `type`). Installed apps index their icons and labels by
 * `type` and would crash on `type: null`, so place lists only include
 * those places for clients that say they can show them: the admin and app
 * versions built for categories.
 */
export const CLIENT_SUPPORTS_HEADER = 'x-client-supports';

export function clientSupports(header: string | string[] | undefined, feature: string): boolean {
  const value = Array.isArray(header) ? header.join(',') : (header ?? '');
  return value
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .includes(feature);
}

/** True when the request comes from a client that only knows the six legacy types. */
export const LegacyClient = createParamDecorator((_data: unknown, ctx: ExecutionContext): boolean => {
  const req = ctx.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>();
  return !clientSupports(req.headers[CLIENT_SUPPORTS_HEADER], 'categories');
});

/**
 * True when the request's `X-Client-Supports` header lists `feature`.
 * Used for behaviour that needs app support (e.g. `place-duplicates`: the
 * staff app handles the 409 `POSSIBLE_DUPLICATE` and sends `gpsFix`); every
 * other client keeps the behaviour it had.
 */
export const ClientSupports = createParamDecorator((feature: string, ctx: ExecutionContext): boolean => {
  const req = ctx.switchToHttp().getRequest<{ headers: Record<string, string | string[] | undefined> }>();
  return clientSupports(req.headers[CLIENT_SUPPORTS_HEADER], feature);
});
