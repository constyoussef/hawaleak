# BL1.1: PostGIS spike report

Part of [`bl-business-location.md`](./bl-business-location.md), proving
[ADR-050](../decisions/ADR-050.md). Everything ran on a local throwaway
container only (`postgis/postgis:18-3.6-alpine`, Postgres 18.6, PostGIS 3.6,
port 5434, database `hawaleak_test`), Prisma 7.9. Neon was never touched. The
spike migration and schema edit were **not** committed; BL1.2 adds them.

**Verdict: ADR-050 holds as written.** The generated column works, the drift
check is clean with one extra schema detail (Q2), and no trigger fallback is
needed (Q6).

```bash
docker run -d --name hawaleak-bl-spike -p 5434:5432 \
  -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=hawaleak_test \
  postgis/postgis:18-3.6-alpine
export DATABASE_URL=postgresql://test:test@localhost:5434/hawaleak_test   # inline, never .env
pnpm --filter @hawaleak/api exec prisma migrate deploy   # today's migrations: clean
pnpm --filter @hawaleak/api exec prisma migrate diff --from-config-datasource --to-schema prisma/schema --exit-code --script
# baseline before the spike: "-- This is an empty migration.", exit 0
```

## Recommended for BL1.2 (copy this)

Migration SQL:

```sql
CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE "Place" ADD COLUMN "geo" geography(Point, 4326)
  GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("lng", "lat"), 4326)::geography) STORED;

CREATE INDEX "Place_geo_idx" ON "Place" USING GIST ("geo");
```

`apps/api/prisma/schema/place.prisma`, in `model Place`:

```prisma
  geo          Unsupported("geography(Point, 4326)")? @default(dbgenerated("(st_setsrid(st_makepoint(lng, lat), 4326))::geography"))
  ...
  @@index([geo], type: Gist)
```

No `previewFeatures` and no `extensions` setting in the generator or
datasource. `prisma validate`, `migrate deploy`, `migrate dev` and the client
all worked without the `postgresqlExtensions` preview feature, because the
migration SQL creates the extension itself and the schema only needs the
`Unsupported` type. That feature would only add extension declarations to the
schema, which nothing here needs.

## Q1. Does Postgres accept the generated expression?

Yes. `migrate deploy` of the SQL above succeeded (`ST_SetSRID`, `ST_MakePoint`
and the `::geography` cast are immutable in PostGIS). Postgres stores it as:

```text
select column_name,column_default,is_generated,generation_expression from information_schema.columns ...
 geo |  | ALWAYS | (st_setsrid(st_makepoint(lng, lat), 4326))::geography
```

## Q2. Drift check

Three variants against the migrated database:

| Variant | Schema | `migrate diff --exit-code` |
| :--- | :--- | :--- |
| 1. Column only | `geo Unsupported(...)?` | exit 2: `DROP INDEX "Place_geo_idx"` and `ALTER COLUMN "geo" DROP DEFAULT` |
| 2. Plus `@@index([geo], type: Gist)` | | exit 2: only `ALTER COLUMN "geo" DROP DEFAULT` |
| 3. Plus `@default(dbgenerated("(st_setsrid(st_makepoint(lng, lat), 4326))::geography"))` | | **exit 0, empty migration** |

Prisma reads a generated column's expression as the column default, so the
schema must declare that default, and the string must equal Postgres's
normalised form above exactly (lower-case function names, `lng, lat` unquoted).
A different string (`dbgenerated("generated")`) gives
`ALTER TABLE "Place" ALTER COLUMN "geo" SET DEFAULT generated;`, exit 2. So the
CI drift check is a real guard on the expression.

## Q3. Prisma client create / update / read

Script run with the repo's generated client against the local database
(created an Area and a Category first):

```text
create keys has geo? false
after create:          POINT(31.8 30.73)
after update lat/lng:  POINT(31.82 30.75)       (update lat 30.75, lng 31.82)
findUnique has geo key? false
createMany + upsert ok
after name-only update: POINT(31.82 30.75)      (unchanged)
direct geo write rejected: column "geo" can only be updated to DEFAULT   (code 428C9)
```

`geo` is never in client types, inputs or results. Writes to `lat`/`lng`
move it automatically; Prisma never sends it. Because the client omits
`Unsupported` fields, `findMany` etc. do not return it and add no cost.

## Q4. `migrate dev --create-only` afterwards

- With no schema change: `-- This is an empty migration.`
- After adding an unrelated nullable column to `Place`: only
  `ALTER TABLE "Place" ADD COLUMN "spikeNote" TEXT;`. No drop or alter of `geo`
  or its index.

The shadow database replays `CREATE EXTENSION IF NOT EXISTS postgis` fine on
this image. Caveat: `migrate dev` on Neon dev needs a role that may create the
shadow database and extension. Not tested (Neon off limits).

## Q5. KNN and `ST_DWithin`

Points near Faqous (30.73, 31.80): near (30.731, 31.801), mid (30.745, 31.815),
far (30.80, 31.90), and a Cairo point (30.04, 31.23). Via `Prisma.sql`:

```sql
SELECT name, ST_Distance(geo, ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography) AS m
FROM "Place"
WHERE ST_DWithin(geo, ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography, 20000)
ORDER BY geo <-> ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography
LIMIT 10
```

```text
near 146.5 m   (independent haversine 146.6)
mid  2197.5 m  (haversine 2199.4)
far  12324.1 m (haversine 12323.9)
Cairo: excluded (more than 20 km)
```

Order is correct; the spheroid-vs-sphere difference is under 2 m. Viewport:
`geo && ST_MakeEnvelope(31.79,30.72,31.82,30.75,4326)::geography` returned
`[mid, near]`.

`EXPLAIN` (table has about 4 rows, so run with `SET enable_seqscan = off`, which
is needed to show the index at this size):

```text
Limit
  -> Index Scan using "Place_geo_idx" on "Place"
       Index Cond: (geo && _st_expand('...'::geography, '20000'::double precision))
       Order By: (geo <-> '...'::geography)
       Filter: st_dwithin(geo, '...'::geography, '20000'::double precision, true)
```

Both the radius prefilter and the KNN ordering use the GiST index. The planner
choosing it at real table sizes was not measured.

## Q6. Trigger fallback

Not needed: Q1 to Q4 all passed, so it was not built or tested.

## CI image

`postgis/postgis:18-3.6-alpine` is the verified tag (Neon production is 18.7
with PostGIS 3.6.4; the image has 18.6 and 3.6). On a fresh database in this
container: `migrate deploy` of today's migrations applied, the drift check
exited 0, and `jest usage.integration` passed (42 of 42, with
`REQUIRE_INTEGRATION_DB=1`). This PR switches the `test-api` service to it.

## Caveats

- `docker-compose.yaml`'s `postgres` service stays on `postgres:16-alpine`. The
  VPS runs it on an existing major-16 data volume, so changing the major would
  break deploys. It has no PostGIS either, so the local compose container and
  the VPS database need their own plan before production relies on `geo`
  (ADR-050 already lists this under Disadvantages).
- The `dbgenerated(...)` string must match Postgres's normalised expression
  exactly. If Neon's PostGIS 3.6.4 or Postgres 18.7 normalises it differently,
  the drift check (CI) will not notice, since CI uses this image; check
  `generation_expression` on the Neon dev branch when BL1.2 first applies it.
- `prisma migrate diff --from-empty` would print `DEFAULT <expr>` for `geo`
  (not the generated clause). Never generate or apply SQL from it; the
  migration files are hand-written for this column. `prisma db push` must not
  be used on a database with `geo`.
- Each later point table (`Building`, `BuildingEntrance`) needs the same three
  parts: generated column, GiST index, and the `dbgenerated` default.
