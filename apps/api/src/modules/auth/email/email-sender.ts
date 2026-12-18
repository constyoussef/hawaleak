import { Logger } from '@nestjs/common';

export type EmailLocale = 'ar' | 'en';

/** Sends the sign-in code email (ADR-075). Implementations must throw on failure. */
export interface EmailSender {
  sendLoginCode(to: string, code: string, locale: EmailLocale): Promise<void>;
}

/** Nest injection token for the active sender. */
export const EMAIL_SENDER = Symbol('EMAIL_SENDER');

/**
 * Used in tests and local development. Keeps what it "sent" in memory (so
 * tests can read the code) and writes the code to the log ONLY when
 * NODE_ENV is `development`; in any other environment nothing secret is logged.
 */
export class FakeEmailSender implements EmailSender {
  private readonly log = new Logger('FakeEmailSender');
  readonly sent: { to: string; code: string; locale: EmailLocale }[] = [];

  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  async sendLoginCode(to: string, code: string, locale: EmailLocale): Promise<void> {
    this.sent.push({ to, code, locale });
    if (this.sent.length > 50) this.sent.shift();
    if (this.env.NODE_ENV === 'development') this.log.log(`sign-in code for ${to}: ${code}`);
  }
}
