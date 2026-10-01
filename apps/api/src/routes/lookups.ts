import { Elysia, t } from 'elysia'
import { db } from '../lib/db'
import { authGuard } from '../middleware/auth'
import {
  lkpItemType, lkpCategory, lkpStatus, lkpPriority, lkpImpact, lkpLikelihood,
  lkpRcaMethod, lkpRcaCategory, lkpBenefitType, lkpWasteType, lkpRole,
  lkpSPillar, lkpVsmNodeType, lkpVsmEdgeType, lkpVsmMapState, processAreas, teams, users,
} from '@kaizen/db'
import { eq, and, or, isNull, asc, ne } from 'drizzle-orm'
import { ROLE } from '@kaizen/shared'

// Helper: return rows scoped to tenant (null tenantId = system defaults for all tenants)
function tenantFilter(table: { tenantId: any }, tenantId: number) {
  return or(isNull(table.tenantId), eq(table.tenantId, tenantId))
}

export const lookupRoutes = new Elysia({ prefix: '/lookups' })
  .use(authGuard)

  .get('/item-types', async ({ user }) => {
    const data = await db
      .select()
      .from(lkpItemType)
      .where(and(eq(lkpItemType.isActive, true), tenantFilter(lkpItemType, user.tenantId)))
      .orderBy(asc(lkpItemType.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List item types' } })

  .get('/categories', async ({ user }) => {
    const data = await db
      .select()
      .from(lkpCategory)
      .where(and(eq(lkpCategory.isActive, true), tenantFilter(lkpCategory, user.tenantId)))
      .orderBy(asc(lkpCategory.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List categories' } })

  .get('/statuses', async ({ query }) => {
    const where = query.entityType
      ? and(eq(lkpStatus.isActive, true), eq(lkpStatus.entityType, query.entityType))
      : eq(lkpStatus.isActive, true)
    const data = await db
      .select()
      .from(lkpStatus)
      .where(where)
      .orderBy(asc(lkpStatus.entityType), asc(lkpStatus.sortOrder))
    return { success: true, data }
  }, {
    query: t.Object({ entityType: t.Optional(t.String()) }),
    detail: { tags: ['lookups'], summary: 'List statuses — filter by entityType (item|action|rca|...)' },
  })

  .get('/priorities', async () => {
    const data = await db
      .select()
      .from(lkpPriority)
      .where(eq(lkpPriority.isActive, true))
      .orderBy(asc(lkpPriority.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List priorities' } })

  .get('/impacts', async () => {
    const data = await db
      .select()
      .from(lkpImpact)
      .where(eq(lkpImpact.isActive, true))
      .orderBy(asc(lkpImpact.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List impact levels' } })

  .get('/likelihoods', async () => {
    const data = await db
      .select()
      .from(lkpLikelihood)
      .where(eq(lkpLikelihood.isActive, true))
      .orderBy(asc(lkpLikelihood.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List likelihood levels' } })

  .get('/rca-methods', async ({ user }) => {
    const data = await db
      .select()
      .from(lkpRcaMethod)
      .where(and(eq(lkpRcaMethod.isActive, true), tenantFilter(lkpRcaMethod, user.tenantId)))
      .orderBy(asc(lkpRcaMethod.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List RCA methods' } })

  .get('/rca-categories', async ({ user }) => {
    const data = await db
      .select()
      .from(lkpRcaCategory)
      .where(and(eq(lkpRcaCategory.isActive, true), tenantFilter(lkpRcaCategory, user.tenantId)))
      .orderBy(asc(lkpRcaCategory.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List RCA categories (fishbone arms)' } })

  .get('/benefit-types', async ({ user }) => {
    const data = await db
      .select()
      .from(lkpBenefitType)
      .where(and(eq(lkpBenefitType.isActive, true), tenantFilter(lkpBenefitType, user.tenantId)))
      .orderBy(asc(lkpBenefitType.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List benefit types' } })

  .get('/waste-types', async () => {
    const data = await db
      .select()
      .from(lkpWasteType)
      .where(eq(lkpWasteType.isActive, true))
      .orderBy(asc(lkpWasteType.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List waste types (Muda/Muri/Mura + DOWNTIME)' } })

  .get('/roles', async ({ user }) => {
    const where = user.roleCode === ROLE.SUPER_ADMIN
      ? eq(lkpRole.isActive, true)
      : and(eq(lkpRole.isActive, true), ne(lkpRole.code, ROLE.SUPER_ADMIN))
    const data = await db
      .select()
      .from(lkpRole)
      .where(where)
      .orderBy(asc(lkpRole.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List roles (super_admin hidden unless caller is super_admin)' } })

  .get('/s-pillars', async () => {
    const data = await db
      .select()
      .from(lkpSPillar)
      .where(eq(lkpSPillar.isActive, true))
      .orderBy(asc(lkpSPillar.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List 5S pillars' } })

  .get('/vsm-node-types', async () => {
    const data = await db
      .select()
      .from(lkpVsmNodeType)
      .orderBy(asc(lkpVsmNodeType.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List VSM node types' } })

  .get('/vsm-edge-types', async () => {
    const data = await db
      .select()
      .from(lkpVsmEdgeType)
      .orderBy(asc(lkpVsmEdgeType.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List VSM edge types (push / pull / info flow)' } })

  // ─── Process areas (scoped to tenant) ─────────────────────────────────────
  .get('/areas', async ({ user }) => {
    const data = await db
      .select({ id: processAreas.id, name: processAreas.name, description: processAreas.description, parentId: processAreas.parentId })
      .from(processAreas)
      .where(and(eq(processAreas.tenantId, user.tenantId), eq(processAreas.isActive, true), isNull(processAreas.archivedAt)))
      .orderBy(asc(processAreas.name))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List process areas for tenant' } })

  // ─── Teams (scoped to tenant) ──────────────────────────────────────────────
  .get('/teams', async ({ user }) => {
    const data = await db
      .select({ id: teams.id, name: teams.name, description: teams.description })
      .from(teams)
      .where(and(eq(teams.tenantId, user.tenantId), eq(teams.isActive, true), isNull(teams.archivedAt)))
      .orderBy(asc(teams.name))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List teams for tenant' } })

  // ─── Users in tenant (for assignee dropdowns) ─────────────────────────────
  .get('/users', async ({ user }) => {
    const data = await db
      .select({ id: users.id, email: users.email, firstName: users.firstName, lastName: users.lastName })
      .from(users)
      .where(and(
        eq(users.tenantId, user.tenantId),
        eq(users.isActive, true),
        isNull(users.archivedAt),
      ))
      .orderBy(asc(users.firstName), asc(users.lastName))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List users in current tenant (for assignee dropdowns)' } })

  // ─── VSM Map States (current-state vs future-state) ───────────────────────
  .get('/vsm-map-states', async () => {
    const data = await db
      .select()
      .from(lkpVsmMapState)
      .orderBy(asc(lkpVsmMapState.sortOrder))
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List VSM map states (current-state / future-state)' } })
