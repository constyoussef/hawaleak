import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { PrismaService } from '../../prisma.service'
import { EvidenceService } from '../claims/evidence.service'
import { JobRunner } from './job-runner'

export const EVIDENCE_RETENTION_DAYS = 90
const BATCH = 200

/** True when the object was already gone (S3 normally answers 204 anyway). */
const isMissing = (e: unknown) =>
  typeof e === 'object' &&
  e !== null &&
  ['NoSuchKey', 'NotFound'].includes((e as { name?: string }).name ?? '')

/**
 * Deletes claim photos 90 days after the decision and stamps
 * `evidenceDeletedAt` (the key stays on the row; the officer route then
 * answers 404). Re-running finds nothing new.
 */
@Injectable()
export class EvidenceRetentionJob {
  static readonly NAME = 'evidence-retention'
  private readonly log = new Logger(EvidenceRetentionJob.name)

  constructor(
    private readonly runner: JobRunner,
    private readonly prisma: PrismaService,
    private readonly evidence: EvidenceService,
  ) {}

  @Cron('0 3 * * *', { name: EvidenceRetentionJob.NAME, timeZone: 'Africa/Cairo' })
  async tick() {
    await this.runner.run(EvidenceRetentionJob.NAME, () => this.work())
  }

  async work(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - EVIDENCE_RETENTION_DAYS * 86_400_000)
    const due = await this.prisma.claimRequest.findMany({
      where: {
        photoKey: { not: null },
        evidenceDeletedAt: null,
        decidedAt: { lt: cutoff },
      },
      orderBy: { decidedAt: 'asc' },
      take: BATCH,
      select: { id: true, photoKey: true },
    })
    let deleted = 0
    let failed = 0
    for (const claim of due) {
      try {
        try {
          await this.evidence.delete(claim.photoKey!)
        } catch (e) {
          if (!isMissing(e)) throw e
        }
        await this.prisma.claimRequest.updateMany({
          where: { id: claim.id, evidenceDeletedAt: null },
          data: { evidenceDeletedAt: now },
        })
        deleted++
      } catch (e) {
        failed++
        this.log.warn(`claim ${claim.id}: ${e instanceof Error ? e.message : e}`)
      }
    }
    if (failed) throw new Error(`${failed} of ${due.length} evidence deletions failed (${deleted} done)`)
    return deleted
  }
}
