import { drizzle } from 'drizzle-orm/mysql2'
import { connectUtc, migrateDatabaseUrl } from '../connection'
import * as schema from '../schema'
import {
  seedLkpItemType, seedLkpCategory, seedLkpStatus, seedLkpPriority,
  seedLkpImpact, seedLkpLikelihood, seedLkpRcaMethod, seedLkpRcaCategory,
  seedLkpBenefitType, seedLkpWasteType, seedLkpRole, seedLkpSPillar,
  seedLkpVsmNodeType, seedLkpVsmEdgeType, seedLkpVsmMapState,
} from './data'
import { eq, and, isNull } from 'drizzle-orm'

async function seed() {
  // Seed runs as a job with the migration user when one is configured.
  const connection = await connectUtc(migrateDatabaseUrl())

  const db = drizzle(connection, { schema, mode: 'default' })

  console.log('🌱 Seeding lookup tables...')

  // Insert only if code doesn't exist (idempotent)
  for (const row of seedLkpItemType) {
    await db.insert(schema.lkpItemType)
      .values({ ...row, isActive: true, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_item_type')

  for (const row of seedLkpCategory) {
    await db.insert(schema.lkpCategory)
      .values({ ...row, isActive: true, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_category')

  for (const row of seedLkpStatus) {
    await db.insert(schema.lkpStatus)
      .values({ ...row, isActive: true, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label, color: row.color } })
  }
  console.log('  ✓ lkp_status')

  for (const row of seedLkpPriority) {
    await db.insert(schema.lkpPriority)
      .values({ ...row, isActive: true, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_priority')

  for (const row of seedLkpImpact) {
    await db.insert(schema.lkpImpact)
      .values({ ...row, isActive: true, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_impact')

  for (const row of seedLkpLikelihood) {
    await db.insert(schema.lkpLikelihood)
      .values({ ...row, isActive: true, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_likelihood')

  for (const row of seedLkpRcaMethod) {
    await db.insert(schema.lkpRcaMethod)
      .values({ ...row, isActive: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_rca_method')

  for (const row of seedLkpRcaCategory) {
    await db.insert(schema.lkpRcaCategory)
      .values({ ...row, isActive: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_rca_category')

  for (const row of seedLkpBenefitType) {
    await db.insert(schema.lkpBenefitType)
      .values({ ...row, isActive: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_benefit_type')

  for (const row of seedLkpWasteType) {
    await db.insert(schema.lkpWasteType)
      .values({ ...row, isActive: true, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_waste_type')

  for (const row of seedLkpRole) {
    await db.insert(schema.lkpRole)
      .values({ ...row, isActive: true, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_role')

  for (const row of seedLkpSPillar) {
    await db.insert(schema.lkpSPillar)
      .values({ ...row, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_s_pillar')

  for (const row of seedLkpVsmNodeType) {
    await db.insert(schema.lkpVsmNodeType)
      .values({ ...row, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label, shape: row.shape } })
  }
  console.log('  ✓ lkp_vsm_node_type')

  for (const row of seedLkpVsmEdgeType) {
    await db.insert(schema.lkpVsmEdgeType)
      .values({ ...row, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label, lineStyle: row.lineStyle } })
  }
  console.log('  ✓ lkp_vsm_edge_type')

  for (const row of seedLkpVsmMapState) {
    await db.insert(schema.lkpVsmMapState)
      .values({ ...row, isSystem: true })
      .onDuplicateKeyUpdate({ set: { label: row.label } })
  }
  console.log('  ✓ lkp_vsm_map_state')

  // ─── Test users & tenant ────────────────────────────────────────────────────
  console.log('\n🧪 Seeding test tenant and users...')

  // Look up role IDs — lkp_role rows are already seeded above
  const [superAdminRole] = await db
    .select({ id: schema.lkpRole.id })
    .from(schema.lkpRole)
    .where(eq(schema.lkpRole.code, 'super_admin'))
  const [contributorRole] = await db
    .select({ id: schema.lkpRole.id })
    .from(schema.lkpRole)
    .where(eq(schema.lkpRole.code, 'contributor'))
  const [viewerRole] = await db
    .select({ id: schema.lkpRole.id })
    .from(schema.lkpRole)
    .where(eq(schema.lkpRole.code, 'viewer'))
  const [managerRole] = await db
    .select({ id: schema.lkpRole.id })
    .from(schema.lkpRole)
    .where(eq(schema.lkpRole.code, 'manager'))

  if (!superAdminRole) {
    throw new Error('lkp_role super_admin missing — lookup seed must run before user seed')
  }

  // Production seed: lookups plus one bootstrap super admin. Demo tenant,
  // test users, and demo actions run only when SEED_DEMO=true.
  if (process.env.SEED_DEMO !== 'true') {
    const email = process.env.SUPER_ADMIN_EMAIL
    const password = process.env.SUPER_ADMIN_PASSWORD
    if (email && password && !password.startsWith('replace_with')) {
      const slug = process.env.SUPER_ADMIN_TENANT_SLUG ?? 'primary'
      // Insert only when missing: an existing tenant keeps the name its admins gave it.
      await db.insert(schema.tenants).ignore()
        .values({ name: 'Primary', slug, isActive: true })
      const [tenant] = await db
        .select({ id: schema.tenants.id })
        .from(schema.tenants)
        .where(eq(schema.tenants.slug, slug))
      if (!tenant) throw new Error('Bootstrap tenant missing after insert')
      const [existing] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.email, email))
      if (existing) {
        // Never overwrite a live password hash: re-running the seed must not
        // reset a password the admin has since changed.
        console.log(`  ✓ super admin '${email}' already exists (left unchanged)`)
        await connection.end()
        console.log('\n✅ Seed complete (lookups). Set SEED_DEMO=true for demo users.')
        return
      }
      const hash = await Bun.password.hash(password, { algorithm: 'bcrypt', cost: 12 })
      await db.insert(schema.users).ignore()
        .values({
          email,
          passwordHash: hash,
          firstName:    'Super',
          lastName:     'Admin',
          isSuperAdmin: true,
          isActive:     true,
          tenantId:     tenant.id,
          roleId:       superAdminRole.id,
        })
      console.log(`  ✓ bootstrap super admin '${email}' in tenant '${slug}'`)
    } else {
      throw new Error('SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD must be set to bootstrap an admin')
    }
    await connection.end()
    console.log('\n✅ Seed complete (lookups + bootstrap admin). Set SEED_DEMO=true for demo users.')
    return
  }

  if (!contributorRole || !viewerRole || !managerRole) {
    throw new Error('lkp_role rows not found — lookup seed must run before user seed')
  }

  // Test tenant (slug: 'test') — idempotent
  await db.insert(schema.tenants).ignore()
    .values({ name: 'Test Tenant', slug: 'test', isActive: true })

  const [testTenant] = await db
    .select({ id: schema.tenants.id })
    .from(schema.tenants)
    .where(eq(schema.tenants.slug, 'test'))

  if (!testTenant) throw new Error('Test tenant not found after insert')
  console.log(`  ✓ tenant 'test' (id=${testTenant.id})`)

  // Super-admin test user
  const adminEmail    = process.env.SUPER_ADMIN_EMAIL    ?? process.env.TEST_ADMIN_EMAIL    ?? 'admin@example.com'
  const adminPassword = process.env.SUPER_ADMIN_PASSWORD ?? process.env.TEST_ADMIN_PASSWORD ?? 'replace_with_strong_password'
  const adminHash     = await Bun.password.hash(adminPassword, { algorithm: 'bcrypt', cost: 12 })

  // Super admin: insert only when missing, never overwrite its password hash.
  await db.insert(schema.users).ignore()
    .values({
      email:        adminEmail,
      passwordHash: adminHash,
      firstName:    'Test',
      lastName:     'Admin',
      isSuperAdmin: true,
      isActive:     true,
      tenantId:     testTenant.id,
      roleId:       superAdminRole.id,
    })

  const [adminUser] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, adminEmail))

  if (!adminUser) throw new Error('Admin user not found after insert')
  console.log(`  ✓ user '${adminEmail}' (super_admin, id=${adminUser.id})`)

  // Contributor test user
  const contribEmail    = process.env.TEST_USER_EMAIL    ?? 'contributor@example.com'
  const contribPassword = process.env.TEST_USER_PASSWORD ?? 'replace_with_test_password'
  const contribHash     = await Bun.password.hash(contribPassword, { algorithm: 'bcrypt', cost: 12 })

  await db.insert(schema.users)
    .values({
      email:        contribEmail,
      passwordHash: contribHash,
      firstName:    'Test',
      lastName:     'Contributor',
      isSuperAdmin: false,
      isActive:     true,
      tenantId:     testTenant.id,
      roleId:       contributorRole.id,
    })
    .onDuplicateKeyUpdate({ set: { passwordHash: contribHash, roleId: contributorRole.id } })

  const [contribUser] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, contribEmail))

  if (!contribUser) throw new Error('Contributor user not found after insert')
  console.log(`  ✓ user '${contribEmail}' (contributor, id=${contribUser.id})`)



  // Viewer test user
  const viewerEmail    = process.env.TEST_VIEWER_EMAIL    ?? 'viewer@example.com'
  const viewerPassword = process.env.TEST_VIEWER_PASSWORD ?? 'replace_with_test_password'
  const viewerHash     = await Bun.password.hash(viewerPassword, { algorithm: 'bcrypt', cost: 12 })

  await db.insert(schema.users)
    .values({
      email:        viewerEmail,
      passwordHash: viewerHash,
      firstName:    'Test',
      lastName:     'Viewer',
      isSuperAdmin: false,
      isActive:     true,
      tenantId:     testTenant.id,
      roleId:       viewerRole.id,
    })
    .onDuplicateKeyUpdate({ set: { passwordHash: viewerHash, roleId: viewerRole.id } })

  const [viewerUser] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, viewerEmail))

  if (!viewerUser) throw new Error('Viewer user not found after insert')
  console.log(`  ✓ user '${viewerEmail}' (viewer, id=${viewerUser.id})`)



  // Manager test user
  const managerEmail    = process.env.TEST_MANAGER_EMAIL    ?? 'manager@example.com'
  const managerPassword = process.env.TEST_MANAGER_PASSWORD ?? 'replace_with_test_password'
  const managerHash     = await Bun.password.hash(managerPassword, { algorithm: 'bcrypt', cost: 12 })

  await db.insert(schema.users)
    .values({
      email:        managerEmail,
      passwordHash: managerHash,
      firstName:    'Test',
      lastName:     'Manager',
      isSuperAdmin: false,
      isActive:     true,
      tenantId:     testTenant.id,
      roleId:       managerRole.id,
    })
    .onDuplicateKeyUpdate({ set: { passwordHash: managerHash, roleId: managerRole.id } })

  const [managerUser] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, managerEmail))

  if (!managerUser) throw new Error('Manager user not found after insert')
  console.log(`  ✓ user '${managerEmail}' (manager, id=${managerUser.id})`)



  // ─── Demo actions (overdue, so the dashboard shows real data) ─────────────
  console.log('\n📋 Seeding demo actions...')

  // Need status IDs for actions
  const [notStartedStatus] = await db.select({ id: schema.lkpStatus.id })
    .from(schema.lkpStatus)
    .where(eq(schema.lkpStatus.code, 'not_started'))
  const [inProgressStatus] = await db.select({ id: schema.lkpStatus.id })
    .from(schema.lkpStatus)
    .where(eq(schema.lkpStatus.code, 'in_progress'))

  // Need priority IDs
  const [mediumPriority] = await db.select({ id: schema.lkpPriority.id })
    .from(schema.lkpPriority)
    .where(eq(schema.lkpPriority.code, 'medium'))
  const [highPriority] = await db.select({ id: schema.lkpPriority.id })
    .from(schema.lkpPriority)
    .where(eq(schema.lkpPriority.code, 'high'))

  // Get first 5 item IDs from this tenant to link actions to
  const tenantItems = await db.select({ id: schema.items.id })
    .from(schema.items)
    .where(eq(schema.items.tenantId, testTenant.id))
    .limit(5)

  if (tenantItems.length > 0 && notStartedStatus && inProgressStatus && mediumPriority && highPriority) {
    const demoActions = [
      { title: 'Update risk assessment documentation',    description: 'Risk register needs updating after last audit',         statusId: notStartedStatus.id, priorityId: highPriority.id,   assignedTo: adminUser.id,   itemId: tenantItems[0].id,                             daysAgo: 17 },
      { title: 'Install safety guard on press machine',   description: 'Identified during 5S walk — critical safety action',    statusId: notStartedStatus.id, priorityId: highPriority.id,   assignedTo: contribUser.id, itemId: tenantItems[1]?.id ?? tenantItems[0].id,        daysAgo: 22 },
      { title: 'Complete root cause analysis for defect', description: '5-Why analysis pending from last sprint review',         statusId: notStartedStatus.id, priorityId: mediumPriority.id, assignedTo: adminUser.id,   itemId: tenantItems[2]?.id ?? tenantItems[0].id,        daysAgo: 12 },
      { title: 'Train team on new SOP v3.2',              description: 'Training scheduled but not yet completed',               statusId: notStartedStatus.id, priorityId: mediumPriority.id, assignedTo: contribUser.id, itemId: tenantItems[3]?.id ?? tenantItems[0].id,        daysAgo: 7  },
      { title: 'Close corrective action report #42',      description: 'Verification of fix effectiveness still outstanding',    statusId: inProgressStatus.id, priorityId: highPriority.id,   assignedTo: adminUser.id,   itemId: tenantItems[4]?.id ?? tenantItems[0].id,        daysAgo: 14 },
      { title: 'Review supplier quality data',            description: 'Monthly review missed — data not yet analysed by team', statusId: notStartedStatus.id, priorityId: mediumPriority.id, assignedTo: contribUser.id, itemId: tenantItems[0].id,                             daysAgo: 4  },
    ]

    // Fetch existing non-archived action titles for this tenant to avoid duplicates
    const existingActions = await db
      .select({ title: schema.actions.title })
      .from(schema.actions)
      .where(and(eq(schema.actions.tenantId, testTenant.id), isNull(schema.actions.archivedAt)))
    const existingTitles = new Set(existingActions.map(a => a.title))

    let inserted = 0
    for (const a of demoActions) {
      if (existingTitles.has(a.title)) continue
      const dueDate = new Date(Date.now() - a.daysAgo * 24 * 60 * 60 * 1000)
      await db.insert(schema.actions).values({
        tenantId:    testTenant.id,
        itemId:      a.itemId,
        title:       a.title,
        description: a.description,
        statusId:    a.statusId,
        priorityId:  a.priorityId,
        assignedTo:  a.assignedTo,
        createdBy:   adminUser.id,
        dueDate,
      })
      inserted++
    }
    console.log(`  ✓ ${inserted} demo actions inserted (${demoActions.length - inserted} already existed)`)
  } else {
    console.log('  ⚠ Skipped demo actions — no items or status IDs found')
  }

  await connection.end()
  console.log('\n✅ Seed complete.')
}

seed().catch((err) => {
  console.error('Seed failed:', err)
  process.exit(1)
})
