import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

type Sql = mysql.Connection

async function hasRows(connection: Sql, statement: string, params: unknown[]): Promise<boolean> {
  const [rows] = await connection.query(statement, params)
  return Array.isArray(rows) && rows.length > 0
}

function indexExists(connection: Sql, table: string, index: string): Promise<boolean> {
  return hasRows(
    connection,
    `SELECT 1 FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ? LIMIT 1`,
    [table, index],
  )
}

function fkExists(connection: Sql, table: string, name: string): Promise<boolean> {
  return hasRows(
    connection,
    `SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
     WHERE table_schema = DATABASE() AND table_name = ? AND constraint_name = ? AND constraint_type = 'FOREIGN KEY'
     LIMIT 1`,
    [table, name],
  )
}

async function columnIsNullable(connection: Sql, table: string, column: string): Promise<boolean> {
  const [rows] = await connection.query(
    `SELECT IS_NULLABLE AS nullable FROM information_schema.COLUMNS
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [table, column],
  )
  const list = rows as Array<{ nullable: string }>
  return list[0]?.nullable === 'YES'
}

async function dedupeAuthAttempts(connection: Sql): Promise<void> {
  await connection.query(`
    DELETE a FROM \`auth_attempts\` a
    INNER JOIN \`auth_attempts\` b
      ON a.ip_address = b.ip_address AND a.email = b.email AND a.id < b.id
  `)
}

async function columnExists(connection: Sql, table: string, column: string): Promise<boolean> {
  return hasRows(
    connection,
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ? LIMIT 1`,
    [table, column],
  )
}

/** NULL tenant_id is not unique in MariaDB. Fold it to 0 so system codes stay unique. */
async function uniqueLookupCodes(connection: Sql): Promise<void> {
  const tables: Array<{ table: string; refs: Array<[string, string]>; oldNames: string[]; index: string }> = [
    {
      table: 'lkp_item_type',
      refs: [['items', 'item_type_id']],
      oldNames: ['uq_lkp_item_type_code', 'uq_lkp_item_type_tenant_code'],
      index: 'uq_lkp_item_type_tenant_key',
    },
    {
      table: 'lkp_category',
      refs: [['items', 'category_id']],
      oldNames: ['uq_lkp_category_code', 'uq_lkp_category_tenant_code'],
      index: 'uq_lkp_category_tenant_key',
    },
    {
      table: 'lkp_benefit_type',
      refs: [['benefits', 'benefit_type_id']],
      oldNames: ['uq_lkp_benefit_type_code', 'uq_lkp_benefit_type_tenant_code'],
      index: 'uq_lkp_benefit_type_tenant_key',
    },
  ]

  for (const { table, refs, oldNames, index } of tables) {
    for (const [refTable, refColumn] of refs) {
      await connection.query(`
        UPDATE \`${refTable}\` child
        INNER JOIN \`${table}\` dup ON dup.id = child.\`${refColumn}\`
        INNER JOIN (
          SELECT code, IFNULL(tenant_id, 0) AS tenant_key, MIN(id) AS keep_id
          FROM \`${table}\`
          GROUP BY code, IFNULL(tenant_id, 0)
        ) keep ON keep.code = dup.code AND keep.tenant_key = IFNULL(dup.tenant_id, 0)
        SET child.\`${refColumn}\` = keep.keep_id
        WHERE child.\`${refColumn}\` <> keep.keep_id
      `)
    }
    await connection.query(`
      DELETE dup FROM \`${table}\` dup
      INNER JOIN \`${table}\` keep
        ON keep.code = dup.code
       AND IFNULL(keep.tenant_id, 0) = IFNULL(dup.tenant_id, 0)
       AND keep.id < dup.id
    `)
    if (!(await columnExists(connection, table, 'tenant_key'))) {
      await connection.query(
        `ALTER TABLE \`${table}\` ADD COLUMN \`tenant_key\` int AS (IFNULL(\`tenant_id\`, 0)) STORED`,
      )
    }
    for (const oldName of oldNames) {
      if (await indexExists(connection, table, oldName)) {
        await connection.query(`ALTER TABLE \`${table}\` DROP INDEX \`${oldName}\``)
      }
    }
    if (!(await indexExists(connection, table, index))) {
      await connection.query(
        `CREATE UNIQUE INDEX \`${index}\` ON \`${table}\` (\`tenant_key\`, \`code\`)`,
      )
    }
  }
}
async function finishUpgrade(connection: Sql): Promise<void> {
  if (await indexExists(connection, 'auth_attempts', 'idx_auth_attempts_key')) {
    await dedupeAuthAttempts(connection)
    await connection.query('ALTER TABLE `auth_attempts` DROP INDEX `idx_auth_attempts_key`')
  }
  if (!(await indexExists(connection, 'auth_attempts', 'uq_auth_attempts_ip_email'))) {
    await dedupeAuthAttempts(connection)
    await connection.query(
      'ALTER TABLE `auth_attempts` ADD UNIQUE KEY `uq_auth_attempts_ip_email` (`ip_address`, `email`)',
    )
  }

  await uniqueLookupCodes(connection)

  const archiveFks: Array<[string, string]> = [
    ['rca_whys', 'fk_rca_whys_archived_by'],
    ['rca_contributors', 'fk_rca_contributors_archived_by'],
    ['kaizen_event_items', 'fk_kaizen_event_items_archived_by'],
  ]
  for (const [table, name] of archiveFks) {
    if (!(await fkExists(connection, table, name))) {
      await connection.query(
        `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${name}\` FOREIGN KEY (\`archived_by\`) REFERENCES \`users\` (\`id\`)`,
      )
    }
  }

  await connection.query(`
    UPDATE \`users\` u
    INNER JOIN \`tenant_users\` tu ON tu.user_id = u.id
    INNER JOIN (
      SELECT user_id, MAX(id) AS id
      FROM \`tenant_users\`
      GROUP BY user_id
    ) latest ON latest.id = tu.id
    SET u.tenant_id = tu.tenant_id, u.role_id = tu.role_id
    WHERE u.tenant_id IS NULL OR u.role_id IS NULL
  `)

  const [countRows] = await connection.query(
    'SELECT COUNT(*) AS n FROM `users` WHERE `tenant_id` IS NULL OR `role_id` IS NULL',
  )
  const orphans = Number((countRows as Array<{ n: number }>)[0]?.n ?? 0)
  if (orphans > 0) {
    throw new Error(
      `${orphans} user(s) have no tenant membership. Set users.tenant_id and users.role_id before migrating.`,
    )
  }

  if (await columnIsNullable(connection, 'users', 'tenant_id')) {
    await connection.query('ALTER TABLE `users` MODIFY `tenant_id` int NOT NULL')
  }
  if (await columnIsNullable(connection, 'users', 'role_id')) {
    await connection.query('ALTER TABLE `users` MODIFY `role_id` int NOT NULL')
  }
  if (!(await fkExists(connection, 'users', 'fk_users_tenant'))) {
    await connection.query(
      'ALTER TABLE `users` ADD CONSTRAINT `fk_users_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`)',
    )
  }
  if (!(await fkExists(connection, 'users', 'fk_users_role'))) {
    await connection.query(
      'ALTER TABLE `users` ADD CONSTRAINT `fk_users_role` FOREIGN KEY (`role_id`) REFERENCES `lkp_role` (`id`)',
    )
  }
}

async function runMigrations() {
  const connection = await mysql.createConnection({
    host:     process.env.DB_HOST     ?? 'localhost',
    port:     Number(process.env.DB_PORT ?? 3306),
    user:     process.env.DB_ROOT_USER ?? process.env.DB_USER ?? 'kaizen_app',
    password: process.env.DB_ROOT_PASSWORD ?? process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME     ?? 'kaizen',
    multipleStatements: true,
  })

  const db = drizzle(connection)

  console.log('🚀 Running migrations...')
  await migrate(db, {
    migrationsFolder: path.join(__dirname, '../drizzle'),
  })
  await finishUpgrade(connection)
  console.log('✅ Migrations complete.')

  await connection.end()
}

runMigrations().catch((err) => {
  console.error('Migration failed:', err)
  process.exit(1)
})
