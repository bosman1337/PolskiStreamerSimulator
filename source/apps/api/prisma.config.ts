import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Not `env()`: that throws when the variable is missing, which would break
  // `prisma generate` on a machine that has no database.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
