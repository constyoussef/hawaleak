-- BL1.2 (ADR-050): a PostGIS geography column on Place, for indexed
-- radius and nearest-first queries. Additive: nothing reads it yet (BL1.3
-- ports the queries). It is GENERATED from lat/lng, so it is always in sync
-- and never written by the app. Needs the postgis extension (the CI image is
-- postgis/postgis:18-3.6-alpine; Neon supports it). Existing rows are filled
-- by the table rewrite when the column is added.

CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE "Place" ADD COLUMN "geo" geography(Point, 4326)
  GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint("lng", "lat"), 4326)::geography) STORED;

CREATE INDEX "Place_geo_idx" ON "Place" USING GIST ("geo");
