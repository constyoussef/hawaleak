// Demo places (prisma/demo/places.json): fictional venues in real Cairo
// districts, used as launch/demo content until real data entry replaces them.
//
//   pnpm --filter @hawaleak/api seed:demo            upsert all demo places
//   pnpm --filter @hawaleak/api seed:demo --remove   delete every demo-* place
//
// Safe to re-run: places are upserted by their stable `demo-<type>-<n>` id.
// Production (NODE_ENV=production) needs SEED_DEMO_ALLOW_PRODUCTION=true, and
// then seeds no invented popularity: like/save counts 0, crowd LOW, no rating
// boost, and entryStatus NEEDS_REVIEW so each place lands in the admin review
// queue to be verified or replaced.
import { readFileSync } from 'node:fs';
import prismaClient from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

const { PrismaClient } = prismaClient;
const DEMO_PREFIX = 'demo-';
const remove = process.argv.includes('--remove');
const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !remove && process.env.SEED_DEMO_ALLOW_PRODUCTION !== 'true') {
  console.error(
    'Refusing to seed demo places into production. Set SEED_DEMO_ALLOW_PRODUCTION=true to confirm.',
  );
  process.exit(1);
}

const places = JSON.parse(readFileSync(new URL('./demo/places.json', import.meta.url), 'utf8'));
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

/** Map one JSON entry to Place columns for this environment. */
function toRow({ demo, ...place }) {
  const engagement = isProduction
    ? { likeCount: 0, saveCount: 0, crowdStatus: 'LOW', entryStatus: 'NEEDS_REVIEW' }
    : { ...demo, entryStatus: 'COMPLETE' };
  return { ...place, ...engagement, source: 'DEMO' };
}

try {
  if (remove) {
    const where = { placeId: { startsWith: DEMO_PREFIX } };
    // Children first: these tables reference Place without cascade.
    const [crowd, menu, appts, products, removed] = await prisma.$transaction([
      prisma.crowdUpdate.deleteMany({ where }),
      prisma.menuItem.deleteMany({ where }),
      prisma.appointment.deleteMany({ where }),
      prisma.product.deleteMany({ where }),
      prisma.place.deleteMany({ where: { OR: [{ id: { startsWith: DEMO_PREFIX } }, { source: 'DEMO' }] } }),
    ]);
    console.log(
      `Removed ${removed.count} demo places (+ ${crowd.count + menu.count + appts.count + products.count} related rows).`,
    );
  } else {
    for (const entry of places) {
      if (!entry.id.startsWith(DEMO_PREFIX)) throw new Error(`Demo id must start with ${DEMO_PREFIX}: ${entry.id}`);
      const row = toRow(entry);
      // On re-run, refresh content but never overwrite counters real users produced.
      const { likeCount, saveCount, crowdStatus, entryStatus, ...content } = row;
      await prisma.place.upsert({ where: { id: row.id }, create: row, update: content });
    }
    console.log(`Seeded ${places.length} demo places (${isProduction ? 'production: no engagement data' : 'dev'}).`);
  }
} finally {
  await prisma.$disconnect();
  await pool.end();
}
