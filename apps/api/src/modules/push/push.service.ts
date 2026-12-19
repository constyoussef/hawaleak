import { ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../../prisma.service'
import type { JwtPayload } from '../auth/jwt-payload'
import type { RegisterPushTokenDto } from './dto/push-token.dto'
import { EXPO_PUSH_CLIENT, type ExpoPushClient, type ExpoPushMessage } from './expo-push.client'
import { type PushApp, type PushMessage, renderPush } from './push.templates'

/** `PUSH=on` sends; anything else (unset, `off`, a typo) sends nothing. Tokens register either way. */
export const pushEnabled = (env: NodeJS.ProcessEnv = process.env) => env.PUSH?.trim().toLowerCase() === 'on'

/** Receipts are asked for a day at most; Expo drops them after that. */
export const TICKET_KEEP_MS = 24 * 3_600_000
const RECEIPT_BATCH = 1000
/** A user with many devices still gets a bounded number of sends. */
const MAX_DEVICES = 10
/** An offer that waits an hour in a phone's queue is worse than none. */
const TTL_SECONDS = 600

/** The app a token belongs to, from the token audience. Admin web has no push. */
export function appOfAudience(aud: string | string[] | undefined): PushApp {
  const list = Array.isArray(aud) ? aud : aud ? [aud] : []
  if (list.includes('admin')) throw new ForbiddenException('Push is not available for this app')
  if (list.includes('delivery')) return 'delivery'
  if (list.includes('business')) return 'business'
  return 'consumer'
}

@Injectable()
export class PushService {
  private readonly log = new Logger('Push')

  constructor(
    private readonly prisma: PrismaService,
    @Inject(EXPO_PUSH_CLIENT) private readonly expo: ExpoPushClient,
  ) {}

  // --- tokens ------------------------------------------------------------------

  /** PUT /me/push-token: upsert; a token seen under another account moves to this one. */
  async register(auth: JwtPayload, dto: RegisterPushTokenDto): Promise<{ data: { registered: true } }> {
    const app = appOfAudience(auth.aud)
    const now = new Date()
    const locale = dto.locale.toLowerCase().startsWith('en') ? 'en' : 'ar'
    const fields = { userId: auth.sub, sessionId: auth.sid ?? null, app, platform: dto.platform, locale }
    await this.prisma.pushToken.upsert({
      where: { token: dto.token },
      create: { token: dto.token, ...fields, createdAt: now, lastSeenAt: now },
      update: { ...fields, lastSeenAt: now, disabledAt: null },
    })
    return { data: { registered: true } }
  }

  /** DELETE /me/push-token: the caller's own token only; removing one that is not there is fine. */
  async remove(auth: JwtPayload, token: string): Promise<void> {
    await this.prisma.pushToken.deleteMany({ where: { token, userId: auth.sub } })
  }

  // --- sending -----------------------------------------------------------------

  /**
   * Sends one message to every enabled device the user has for `app`. Never
   * throws: a failed push is logged and the business action goes on.
   */
  async sendToUser(userId: string, app: PushApp, message: PushMessage): Promise<void> {
    if (!pushEnabled()) return
    try {
      const tokens = await this.prisma.pushToken.findMany({
        where: { userId, app, disabledAt: null },
        orderBy: { lastSeenAt: 'desc' },
        take: MAX_DEVICES,
        select: { id: true, token: true, locale: true },
      })
      if (tokens.length === 0) return
      const messages: ExpoPushMessage[] = tokens.map((t) => {
        const text = renderPush(message, t.locale)
        return { to: t.token, title: text.title, body: text.body, data: text.data, sound: 'default', priority: 'high', ttl: TTL_SECONDS }
      })
      const tickets = await this.expo.send(messages)
      for (let i = 0; i < tokens.length; i++) {
        const ticket = tickets[i]
        if (!ticket) continue
        if (ticket.status === 'ok') {
          await this.prisma.pushTicket.create({ data: { ticketId: ticket.id, pushTokenId: tokens[i].id } })
        } else if (ticket.details?.error === 'DeviceNotRegistered') {
          await this.disable(tokens[i].id)
        } else {
          this.log.warn(`push to a device refused: ${ticket.details?.error ?? ticket.message ?? 'unknown'}`)
        }
      }
    } catch (e) {
      this.log.error(`push ${message.id} failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  /** Delivery pushes go to riders by rider profile id; also never throws. */
  async sendToRiders(riderIds: string[], message: PushMessage): Promise<void> {
    if (!pushEnabled() || riderIds.length === 0) return
    try {
      const riders = await this.prisma.riderProfile.findMany({ where: { id: { in: [...new Set(riderIds)] } }, select: { userId: true } })
      for (const r of riders) await this.sendToUser(r.userId, 'delivery', message)
    } catch (e) {
      this.log.error(`push ${message.id} failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  private async disable(pushTokenId: string) {
    await this.prisma.pushToken.updateMany({ where: { id: pushTokenId, disabledAt: null }, data: { disabledAt: new Date() } })
  }

  // --- receipts ----------------------------------------------------------------

  /**
   * Reads receipts for pending tickets (the 15-minute job). A receipt that
   * says DeviceNotRegistered disables its token; every read ticket is
   * deleted, and so is any ticket older than 24 h. Returns tickets handled.
   */
  async processReceipts(now = new Date()): Promise<number> {
    const old = await this.prisma.pushTicket.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - TICKET_KEEP_MS) } } })
    const pending = await this.prisma.pushTicket.findMany({ orderBy: { createdAt: 'asc' }, take: RECEIPT_BATCH, select: { id: true, ticketId: true, pushTokenId: true } })
    let handled = old.count
    if (pending.length === 0) return handled
    const receipts = await this.expo.getReceipts(pending.map((p) => p.ticketId))
    for (const p of pending) {
      const receipt = receipts[p.ticketId]
      if (!receipt) continue
      if (receipt.status === 'error') {
        if (receipt.details?.error === 'DeviceNotRegistered') await this.disable(p.pushTokenId)
        else this.log.warn(`push receipt error: ${receipt.details?.error ?? receipt.message ?? 'unknown'}`)
      }
      await this.prisma.pushTicket.deleteMany({ where: { id: p.id } })
      handled++
    }
    return handled
  }
}

/**
 * Runs a push after the business action committed: not awaited, and a
 * failure (even a thrown one) is logged, never raised.
 */
export function afterCommit(log: Logger, send: () => Promise<void> | undefined): void {
  try {
    void Promise.resolve(send()).catch((e: unknown) => log.warn(`push failed: ${e instanceof Error ? e.message : String(e)}`))
  } catch (e) {
    log.warn(`push failed: ${e instanceof Error ? e.message : String(e)}`)
  }
}
