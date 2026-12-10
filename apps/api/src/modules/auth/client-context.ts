import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { CLIENT_SUPPORTS_HEADER, clientSupports } from '../../common/client-supports';

/** Which app is signing in; becomes the token audience (ADR-045). */
export const CLIENT_APP_HEADER = 'x-client-app';

export type Audience = 'app' | 'admin';

/** What a sign-in request tells us about its client. */
export type ClientContext = {
  /** Sent `X-Client-Supports: refresh`: short access token + refresh token. */
  refresh: boolean;
  /** `X-Client-App: admin` for the admin web; anything else is the mobile app. */
  audience: Audience;
  userAgent?: string;
};

type Headers = Record<string, string | string[] | undefined>;

export function clientContext(headers: Headers): ClientContext {
  const app = headers[CLIENT_APP_HEADER];
  const ua = headers['user-agent'];
  return {
    refresh: clientSupports(headers[CLIENT_SUPPORTS_HEADER], 'refresh'),
    // The audience only ever narrows what a token can do (enforced in P1.5);
    // it grants nothing, so the client may state it.
    audience: (Array.isArray(app) ? app[0] : app)?.trim().toLowerCase() === 'admin' ? 'admin' : 'app',
    userAgent: Array.isArray(ua) ? ua[0] : ua,
  };
}

export const Client = createParamDecorator((_data: unknown, ctx: ExecutionContext): ClientContext => {
  const req = ctx.switchToHttp().getRequest<{ headers: Headers }>();
  return clientContext(req.headers);
});
