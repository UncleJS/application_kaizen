import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

async function runMigrations() {
  const connection = await mysql.createConnection({
    host:     process.env.DB_HOST     ?? 'localhost',
    port:     Number(process.env.DB_PORT ?? 14852),
    user:     process.env.DB_ROOT_USER ?? process.env.DB_USER ?? 'kaizen_app',
    password: process.env.DB_ROOT_PASSWORD ?? process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME     ?? 'kaizen',
    multipleStatements: true,
  })

  const db = drizzle(connection)

  console.log('🚀 Running migrations...')
  await migrate(db, {
    migrationsFolder: path.join(__dirname, '../../drizzle'),
  })
  console.log('✅ Migrations complete.')

  await connection.end()
}

runMigrations().catch((err) => {
  console.error('Migration failed:', err)
  process.exit(1)
})
