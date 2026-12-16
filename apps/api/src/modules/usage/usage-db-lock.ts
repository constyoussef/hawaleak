import { Client } from 'pg'

/** One key for every integration spec that touches the usage tables. */
const USAGE_TABLES_LOCK = 727_001

/**
 * Jest runs integration specs in parallel workers on one database. The usage
 * summary reads totals over whole tables, so a spec that needs the usage
 * tables to hold only its own rows takes this session-level Postgres
 * advisory lock for the whole suite (beforeAll to afterAll). Only the specs
 * that touch usage tables wait for each other; nothing else is serialised.
 * Test code only: never imported by the app.
 */
export async function lockUsageTables(connectionString: string): Promise<() => Promise<void>> {
  const client = new Client({ connectionString })
  await client.connect()
  await client.query('SELECT pg_advisory_lock($1)', [USAGE_TABLES_LOCK])
  return async () => {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [USAGE_TABLES_LOCK])
    } finally {
      await client.end()
    }
  }
}
