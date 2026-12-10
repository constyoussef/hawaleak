// Turn off two-step sign-in for one locked-out account (P1.6 runbook).
//
//   pnpm --filter @hawaleak/api mfa:reset <email> --reason "lost phone, checked by call"
//
// Removes the account's authenticator and backup codes, ends every session
// it has, and writes an audit event. The account then signs in with its
// password; with MFA_REQUIRED=on, an ADMIN is asked to set up a new
// authenticator at sign-in. Run it only after confirming who is asking,
// out of band. Needs DATABASE_URL (export apps/api/.env first).
import prismaClient from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

const { PrismaClient } = prismaClient;
const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith('--'))?.toLowerCase();
const reasonAt = args.indexOf('--reason');
const reason = reasonAt >= 0 ? args[reasonAt + 1] : undefined;

if (!email || !reason) {
  console.error('Usage: mfa:reset <email> --reason "<why, and how the person was checked>"');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

try {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });
  if (!user) {
    console.error(`No account with email ${email}`);
    process.exitCode = 1;
  } else {
    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const factor = await tx.mfaFactor.findUnique({ where: { userId: user.id }, select: { enabledAt: true } });
      // Cascades to the backup codes.
      if (factor) await tx.mfaFactor.delete({ where: { userId: user.id } });
      const sessions = await tx.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now, revokeReason: 'mfa_reset' },
      });
      await tx.auditEvent.create({
        data: {
          actorId: null,
          actorDomain: 'system',
          action: 'mfa.reset',
          entityType: 'User',
          entityId: user.id,
          before: { enabled: !!factor?.enabledAt },
          after: { enabled: false },
          reason,
        },
      });
      return { hadFactor: !!factor, sessions: sessions.count };
    });
    console.log(
      `${email} (${user.role}): ${result.hadFactor ? 'two-step sign-in removed' : 'had no two-step sign-in'}; ` +
        `${result.sessions} session(s) ended.`,
    );
  }
} finally {
  await prisma.$disconnect();
  await pool.end();
}
