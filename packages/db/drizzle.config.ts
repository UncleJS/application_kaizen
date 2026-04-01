import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './src/schema/index.ts',
  out: './drizzle',
  dialect: 'mysql',
  dbCredentials: {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 14852),
    user: process.env.DB_USER ?? 'kaizen_app',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'kaizen',
  },
  verbose: true,
  strict: true,
})
