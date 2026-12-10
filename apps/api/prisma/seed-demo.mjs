// Demo places (prisma/demo/places.json): fictional venues in real Cairo
// districts, used as launch/demo content until real data entry replaces them.
//
//   pnpm --filter @hawaleak/api seed:demo            upsert all demo places
//   pnpm --filter @hawaleak/api seed:demo --remove   delete every demo-* place
//   pnpm --filter @hawaleak/api seed:demo:faqous     upsert ONLY the Faqous test set
//                                                    (prisma/demo/faqous.json, with hours; dev only)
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
const faqous = process.argv.includes('--faqous');
const isProduction = process.env.NODE_ENV === 'production';

if (faqous && isProduction && !remove) {
  console.error('Refusing --faqous in production: the Faqous fakes must never reach the pilot environment.');
  process.exit(1);
}

if (isProduction && !remove && process.env.SEED_DEMO_ALLOW_PRODUCTION !== 'true') {
  console.error(
    'Refusing to seed demo places into production. Set SEED_DEMO_ALLOW_PRODUCTION=true to confirm.',
  );
  process.exit(1);
}

const readJson = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const places = faqous ? readJson('./demo/faqous.json').places : readJson('./demo/places.json');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const daysFromNow = (n) => new Date(Date.now() + n * 86_400_000);
const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
/** Calendar date `n` days from today (UTC midnight, for @db.Date columns). */
const dateFromNow = (n) => {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + n));
};

/** Map one JSON entry to Place columns for this environment. */
function toRow({ demo, hours, exceptions, ...place }) {
  const collectedAt = place.collectedAt === 'OLD' ? daysFromNow(-60) : place.collectedAt === 'NOW' ? new Date() : place.collectedAt;
  if (collectedAt !== undefined) place = { ...place, collectedAt };
  const engagement = isProduction
    ? { likeCount: 0, saveCount: 0, crowdStatus: 'LOW', entryStatus: 'NEEDS_REVIEW' }
    : { ...demo, entryStatus: 'COMPLETE' };
  // M1.2: category from the legacy type; attributes are filled from the
  // legacy columns below, with the migration's own mapping.
  return {
    ...place,
    ...engagement,
    source: 'DEMO',
    categoryId: `cat_${place.type.toLowerCase()}`,
    attributes: {},
    areaId: faqous ? FAQOUS_AREA_ID : DEMO_AREA.id,
  };
}

// M1.3: every place needs an area. The Cairo demo set gets its own area,
// kept COLLECTING so it never shows in the public app; the Faqous test set
// goes in the pilot area the migration created.
const FAQOUS_AREA_ID = 'area_faqous';
const DEMO_AREA = {
  id: 'area_demo_cairo',
  slug: 'demo-cairo',
  slugAr: 'تجربة-القاهرة',
  nameAr: 'القاهرة (تجربة)',
  nameEn: 'Cairo (demo)',
  lat: 30.03,
  lng: 31.25,
  radiusKm: 25,
  status: 'COLLECTING',
  sort: 99,
};

try {
  if (remove) {
    const where = { placeId: { startsWith: DEMO_PREFIX } };
    const demoPlaces = { OR: [{ id: { startsWith: DEMO_PREFIX } }, { source: 'DEMO' }] };
    const businessIds = (await prisma.place.findMany({ where: demoPlaces, select: { businessId: true } })).map(
      (p) => p.businessId,
    );
    // Children first: these tables reference Place without cascade.
    const [crowd, menu, appts, products, removed] = await prisma.$transaction([
      prisma.crowdUpdate.deleteMany({ where }),
      prisma.menuItem.deleteMany({ where }),
      prisma.appointment.deleteMany({ where }),
      prisma.product.deleteMany({ where }),
      prisma.place.deleteMany({ where: demoPlaces }),
    ]);
    // Their businesses go too, once no place is left in them (memberships
    // and invites cascade).
    const businesses = await prisma.business.deleteMany({
      where: { id: { in: [...new Set(businessIds)] }, places: { none: {} } },
    });
    // The demo area goes once nothing is left in it.
    if ((await prisma.place.count({ where: { areaId: DEMO_AREA.id } })) === 0) {
      await prisma.area.deleteMany({ where: { id: DEMO_AREA.id } });
    }
    console.log(
      `Removed ${removed.count} demo places and ${businesses.count} businesses (+ ${crowd.count + menu.count + appts.count + products.count} related rows).`,
    );
  } else {
    if (faqous) {
      if (!(await prisma.area.findUnique({ where: { id: FAQOUS_AREA_ID } }))) {
        throw new Error(`Area ${FAQOUS_AREA_ID} is missing; run the migrations first.`);
      }
    } else {
      await prisma.area.upsert({ where: { id: DEMO_AREA.id }, create: DEMO_AREA, update: {} });
    }
    for (const entry of places) {
      if (!entry.id.startsWith(DEMO_PREFIX)) throw new Error(`Demo id must start with ${DEMO_PREFIX}: ${entry.id}`);
      const row = toRow(entry);
      // On re-run, refresh content but never overwrite counters real users produced.
      const { likeCount, saveCount, crowdStatus, entryStatus, ...content } = row;
      // P1.7: every place belongs to a business. A new demo place gets its
      // own, named like it (as the API does); an existing one keeps its own.
      const existing = await prisma.place.findUnique({ where: { id: row.id }, select: { id: true } });
      if (existing) {
        await prisma.place.update({ where: { id: row.id }, data: content });
      } else {
        await prisma.$transaction(async (tx) => {
          const business = await tx.business.create({
            data: { name: row.name, nameAr: row.nameAr ?? null, primaryCategoryId: row.categoryId },
            select: { id: true },
          });
          await tx.place.create({ data: { ...row, businessId: business.id } });
        });
      }
      if (faqous) {
        // Replace structured hours and exceptions wholesale (idempotent).
        const weekly = (entry.hours ?? []).flatMap(({ days, opens, closes }) =>
          days.map((weekday) => ({ placeId: row.id, weekday, opensMin: toMin(opens), closesMin: toMin(closes) })),
        );
        const exc = (entry.exceptions ?? []).map((e) => ({
          placeId: row.id,
          startsOn: dateFromNow(e.startInDays),
          endsOn: dateFromNow(e.startInDays + e.durationDays - 1),
          closed: e.closed ?? false,
          opensMin: e.opens ? toMin(e.opens) : null,
          closesMin: e.closes ? toMin(e.closes) : null,
          label: e.label ?? null,
        }));
        await prisma.$transaction([
          prisma.placeHours.deleteMany({ where: { placeId: row.id } }),
          prisma.placeHoursException.deleteMany({ where: { placeId: row.id } }),
          prisma.placeHours.createMany({ data: weekly }),
          prisma.placeHoursException.createMany({ data: exc }),
        ]);
      }
    }
    // Same column -> attribute mapping as the categories migration, run for
    // the demo rows only (their attributes were just reset to {}).
    const migration = readFileSync(
      new URL('./migrations/20261209120000_categories_as_data/migration.sql', import.meta.url),
      'utf8',
    );
    const backfills = migration.match(/^UPDATE "Place" p SET "attributes" = [\s\S]*?;$/gm) ?? [];
    if (backfills.length !== 6) throw new Error(`Expected 6 attribute backfills in the migration, found ${backfills.length}`);
    for (const sql of backfills) {
      await prisma.$executeRawUnsafe(sql.replace(' WHERE p."type" = ', ` WHERE p."id" LIKE '${DEMO_PREFIX}%' AND p."type" = `));
    }
    console.log(`Seeded ${places.length} ${faqous ? 'Faqous test' : 'demo'} places (${isProduction ? 'production: no engagement data' : 'dev'}).`);
  }
} finally {
  await prisma.$disconnect();
  await pool.end();
}
