import { Logger } from '@nestjs/common';
import { loginCodeEmail } from './email-templates';
import type { EmailLocale, EmailSender } from './email-sender';

const RESEND_URL = 'https://api.resend.com/emails';

/** Sends through Resend's HTTP API (no SDK). `from` is e.g. `Hawaleak <login@mail.example.com>`. */
export class ResendEmailSender implements EmailSender {
  private readonly log = new Logger('ResendEmailSender');

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async sendLoginCode(to: string, code: string, locale: EmailLocale): Promise<void> {
    const mail = loginCodeEmail(code, locale);
    const res = await this.fetchFn(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: this.from, to: [to], subject: mail.subject, text: mail.text, html: mail.html }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      // The body may name the address, never the code; keep it short.
      const body = (await res.text().catch(() => '')).slice(0, 300);
      this.log.error(`Resend answered ${res.status}: ${body}`);
      throw new Error(`Resend answered ${res.status}`);
    }
  }
}
