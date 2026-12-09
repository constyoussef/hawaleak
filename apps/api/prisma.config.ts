import { defineConfig } from '@prisma/config';

export default defineConfig({
  // Multi-file schema: every .prisma file in prisma/schema/.
  schema: 'prisma/schema',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node prisma/seed.mjs',
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
