import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { CLIENT_SUPPORTS_HEADER, clientSupports } from '../../common/client-supports';

/** Which app is signing in; becomes the token audience (ADR-045). */
export const CLIENT_APP_HEADER = 'x-client-app';

export type Audience = 'app' | 'admin' | 'business';

/** What a sign-in request tells us about its client. */
export type ClientContext = {
  /** Sent `X-Client-Supports: refresh`: short access token + refresh token. */
  refresh: boolean;
  /** `X-Client-App: admin` (admin web) or `business` (business app); anything else is the consumer app. */
  audience: Audience;
  userAgent?: string;
};

type Headers = Record<string, string | string[] | undefined>;

function audienceOf(raw: string | undefined): Audience {
  const v = raw?.trim().toLowerCase();
  return v === 'admin' || v === 'business' ? v : 'app';
}

export function clientContext(headers: Headers): ClientContext {
  const app = headers[CLIENT_APP_HEADER];
  const ua = headers['user-agent'];
  return {
    refresh: clientSupports(headers[CLIENT_SUPPORTS_HEADER], 'refresh'),
    // The audience only ever narrows what a token can do (enforced in P1.5);
    // it grants nothing, so the client may state it.
    audience: audienceOf(Array.isArray(app) ? app[0] : app),
    userAgent: Array.isArray(ua) ? ua[0] : ua,
  };
}

export const Client = createParamDecorator((_data: unknown, ctx: ExecutionContext): ClientContext => {
  const req = ctx.switchToHttp().getRequest<{ headers: Headers }>();
  return clientContext(req.headers);
});
