import type { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { authEmailEnabled } from './auth-email-enabled.guard';
import { EMAIL_SENDER, FakeEmailSender } from './email-sender';
import { ResendEmailSender } from './resend-email-sender';

/**
 * Resend when `RESEND_API_KEY` is set; otherwise the fake, which is only
 * allowed outside production. With `AUTH_EMAIL=on` in production and no key
 * (or no from-address) the API refuses to start, rather than accept codes
 * it can never send.
 */
export const emailSenderProvider: Provider = {
  provide: EMAIL_SENDER,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const key = config.get<string>('RESEND_API_KEY')?.trim();
    const from = config.get<string>('AUTH_EMAIL_FROM')?.trim();
    if (key) {
      if (!from) throw new Error('RESEND_API_KEY is set but AUTH_EMAIL_FROM is not');
      return new ResendEmailSender(key, from);
    }
    if (authEmailEnabled() && process.env.NODE_ENV === 'production') {
      throw new Error('AUTH_EMAIL=on in production needs RESEND_API_KEY and AUTH_EMAIL_FROM');
    }
    return new FakeEmailSender();
  },
};
