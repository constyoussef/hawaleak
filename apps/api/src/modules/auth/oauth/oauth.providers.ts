import type { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppleRevoker } from './apple-revoker';
import { JwksVerifier } from './jwks-verifier';
import { APPLE_VERIFIER, GOOGLE_VERIFIER, OAUTH_ENV } from './oauth-auth.service';
import { authAppleEnabled, authGoogleEnabled, csv } from './oauth-flags';

export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
export const APPLE_JWKS_URL = 'https://appleid.apple.com/auth/keys';

const prod = () => process.env.NODE_ENV === 'production';

/** 32 bytes as 64 hex characters or base64, like MFA_KEY. */
export function parseAppleTokenKey(raw: string | undefined): Buffer | null {
  const value = raw?.trim();
  if (!value) return null;
  const key = /^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value, 'hex') : Buffer.from(value, 'base64');
  if (key.length !== 32) throw new Error('APPLE_TOKEN_KEY must be 32 bytes (64 hex characters or base64)');
  return key;
}

/**
 * Providers for Google and Apple sign-in. With a flag on in production, the
 * API refuses to start when what it needs is missing (as for AUTH_EMAIL):
 * Google needs GOOGLE_CLIENT_IDS; Apple needs APPLE_BUNDLE_IDS and the
 * revocation settings, because deleting an account must revoke at Apple.
 */
export const oauthProviders: Provider[] = [
  { provide: OAUTH_ENV, useFactory: () => process.env },
  {
    provide: GOOGLE_VERIFIER,
    inject: [ConfigService],
    useFactory: (config: ConfigService) => {
      if (authGoogleEnabled() && prod() && !csv(config.get<string>('GOOGLE_CLIENT_IDS')).length) {
        throw new Error('AUTH_GOOGLE=on in production needs GOOGLE_CLIENT_IDS');
      }
      return new JwksVerifier({ jwksUrl: config.get<string>('GOOGLE_JWKS_URL')?.trim() || GOOGLE_JWKS_URL });
    },
  },
  {
    provide: APPLE_VERIFIER,
    inject: [ConfigService],
    useFactory: (config: ConfigService) => {
      if (authAppleEnabled() && prod() && !csv(config.get<string>('APPLE_BUNDLE_IDS')).length) {
        throw new Error('AUTH_APPLE=on in production needs APPLE_BUNDLE_IDS');
      }
      return new JwksVerifier({ jwksUrl: config.get<string>('APPLE_JWKS_URL')?.trim() || APPLE_JWKS_URL });
    },
  },
  {
    provide: AppleRevoker,
    inject: [ConfigService],
    useFactory: (config: ConfigService) => {
      const g = (k: string) => config.get<string>(k)?.trim() || '';
      const teamId = g('APPLE_TEAM_ID');
      const keyId = g('APPLE_KEY_ID');
      const privateKey = g('APPLE_PRIVATE_KEY');
      const tokenKey = parseAppleTokenKey(g('APPLE_TOKEN_KEY'));
      if (teamId && keyId && privateKey && tokenKey) return new AppleRevoker({ teamId, keyId, privateKey, tokenKey });
      if (authAppleEnabled() && prod()) {
        throw new Error('AUTH_APPLE=on in production needs APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY and APPLE_TOKEN_KEY');
      }
      return undefined;
    },
  },
];
