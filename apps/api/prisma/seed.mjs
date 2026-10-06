// Bootstraps the first ADMIN account. There is no public registration —
// further staff accounts are created from the admin panel (POST /users/staff).
// Usage: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... pnpm --filter @hawaleak/api prisma db seed
import prismaClient from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const { PrismaClient } = prismaClient;

const email = process.env.SEED_ADMIN_EMAIL?.toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD;
if (!email || !password || password.length < 8) {
  console.error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (min 8 chars).');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

try {
  const hash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email },
    update: { role: 'ADMIN', password: hash },
    create: { email, password: hash, role: 'ADMIN' },
  });
  console.log(`Admin ready: ${user.email}`);
} finally {
  await prisma.$disconnect();
  await pool.end();
}
