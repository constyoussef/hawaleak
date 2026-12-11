import { Injectable, Logger } from '@nestjs/common'
import * as Sentry from '@sentry/nestjs'
import { PrismaService } from '../../prisma.service'

/** How long one job may hold its lock (and so run), at most. */
const LOCK_TIMEOUT_MS = 10 * 60_000

/** `JOBS=off` (any case) stops every job without a deploy; default on. */
export const jobsEnabled = (env: NodeJS.ProcessEnv = process.env) =>
  env.JOBS?.trim().toLowerCase() !== 'off'

export type JobResult = { skipped: true } | { skipped: false; ok: boolean }

/**
 * Runs one scheduled job (ADR-028): skips when `JOBS=off`, takes a Postgres
 * advisory lock so a second instance (or a deploy overlap) doesn't run it
 * too, records a `JobRun` row, and never throws, so a failing job can't
 * take down the cron callback or the process.
 *
 * Lock choice: `pg_try_advisory_xact_lock` inside an interactive
 * transaction that wraps the job. A session lock (`pg_try_advisory_lock`)
 * would live on whichever pooled connection ran the query, so the unlock
 * could land on another one and the lock would leak (and it doesn't survive
 * a transaction-mode pooler). A transaction lock is pinned to its
 * transaction, is released by Postgres on commit, rollback or a dead
 * connection, and needs no unlock. The cost is one pooled connection held
 * idle for the job's duration; that is fine here because every job is
 * batch-limited and short (the transaction times out after 10 minutes). The
 * job's own work uses other connections, and the JobRun row is written
 * on those too (not in the lock transaction), so it survives a failure.
 */
@Injectable()
export class JobRunner {
  private readonly log = new Logger('Jobs')

  constructor(private readonly prisma: PrismaService) {}

  /** `fn` returns how many items it handled. */
  async run(name: string, fn: () => Promise<number>): Promise<JobResult> {
    if (!jobsEnabled()) {
      this.log.debug(`${name}: JOBS=off, skipped`)
      return { skipped: true }
    }
    try {
      return await this.prisma.$transaction(
        async (lock) => {
          const rows = await lock.$queryRaw<{ locked: boolean }[]>`
            SELECT pg_try_advisory_xact_lock(hashtext(${`job:${name}`})) AS locked`
          if (!rows[0]?.locked) {
            this.log.log(`${name}: another instance holds the lock, skipped`)
            return { skipped: true } as const
          }
          return { skipped: false, ok: await this.record(name, fn) } as const
        },
        { timeout: LOCK_TIMEOUT_MS, maxWait: 5_000 },
      )
    } catch (e) {
      // The lock itself failed (database down, lock transaction timed out).
      this.log.error(`${name}: could not run: ${errorText(e)}`)
      Sentry.captureException(e)
      return { skipped: false, ok: false }
    }
  }

  /** Writes the JobRun row around `fn`; returns whether the job succeeded. */
  private async record(name: string, fn: () => Promise<number>): Promise<boolean> {
    const run = await this.prisma.jobRun.create({
      data: { name },
      select: { id: true },
    })
    let ok = false
    let count: number | null = null
    let error: string | null = null
    try {
      count = await fn()
      ok = true
      this.log.log(`${name}: done, ${count} handled`)
    } catch (e) {
      error = errorText(e).slice(0, 2000)
      this.log.error(`${name}: failed: ${error}`)
      Sentry.captureException(e)
    }
    try {
      await this.prisma.jobRun.update({
        where: { id: run.id },
        data: { finishedAt: new Date(), ok, count, error },
      })
    } catch (e) {
      this.log.error(`${name}: could not save the run: ${errorText(e)}`)
    }
    return ok
  }
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
