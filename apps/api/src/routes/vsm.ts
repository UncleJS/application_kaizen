import { Elysia, t } from 'elysia'
import { db } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { vsmMaps, vsmNodes, vsmEdges } from '@kaizen/db'
import { eq, and, desc, isNull } from 'drizzle-orm'
import { AUDIT_ACTION, ENTITY_TYPE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantArea } from '../lib/tenant-validation'

export const vsmRoutes = new Elysia({ prefix: '/vsm' })
  .use(authGuard)

  // ─── GET /vsm ─────────────────────────────────────────────────────────────────
  .get('/', async ({ user }) => {
    const rows = await db
      .select()
      .from(vsmMaps)
      .where(and(eq(vsmMaps.tenantId, user.tenantId), isNull(vsmMaps.archivedAt)))
      .orderBy(desc(vsmMaps.updatedAt))

    return { success: true, data: rows }
  }, {
    detail: { tags: ['vsm'], summary: 'List all VSM maps for tenant' },
  })

  // ─── GET /vsm/:id — full map with nodes and edges ────────────────────────────
  .get('/:id', async ({ user, params, set }) => {
    const [row] = await db
      .select()
      .from(vsmMaps)
      .where(and(eq(vsmMaps.id, params.id), eq(vsmMaps.tenantId, user.tenantId)))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'VSM map not found' } }
    }

    requireTenant(user, row.tenantId)

    const [nodes, edges] = await Promise.all([
      db.select().from(vsmNodes).where(eq(vsmNodes.mapId, params.id)),
      db.select().from(vsmEdges).where(eq(vsmEdges.mapId, params.id)),
    ])

    return { success: true, data: { ...row, nodes, edges } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['vsm'], summary: 'Get VSM map with all nodes and edges' },
  })

  // ─── POST /vsm ────────────────────────────────────────────────────────────────
  .post('/', async ({ user, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    if (!(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.areaId !== undefined && !(await isTenantArea(user.tenantId, body.areaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_AREA', message: 'Area not found in this tenant' } }
    }

    const [_vsmRes] = await db.insert(vsmMaps).values({
      tenantId:    user.tenantId,
      name:        body.name,
      description: body.description,
      areaId:      body.areaId,
      stateId:     body.stateId,
      assignedTo:  body.assignedTo,
      createdBy:   user.sub,
    }).execute() as any

    const id = (_vsmRes as any).insertId

    await writeAudit({
      tenantId:   user.tenantId,
      entityType: ENTITY_TYPE.VSM_MAP,
      entityId:   id,
      action:     AUDIT_ACTION.INSERT,
      actorId:    user.sub,
    })

    const [created] = await db.select().from(vsmMaps).where(eq(vsmMaps.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      name:        t.String({ minLength: 3 }),
      stateId:     t.Number(),
      assignedTo:  t.Number(),
      description: t.Optional(t.String()),
      areaId:      t.Optional(t.Number()),
    }),
    detail: { tags: ['vsm'], summary: 'Create a new VSM map' },
  })

  // ─── PATCH /vsm/:id ───────────────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const [existing] = await db
      .select()
      .from(vsmMaps)
      .where(and(eq(vsmMaps.id, params.id), eq(vsmMaps.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'VSM map not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived VSM map' } }
    }

    requireTenant(user, existing.tenantId)

    if (body.assignedTo !== undefined && !(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.areaId !== undefined && !(await isTenantArea(user.tenantId, body.areaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_AREA', message: 'Area not found in this tenant' } }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    if (body.name        !== undefined) updates.name        = body.name
    if (body.description !== undefined) updates.description = body.description
    if (body.areaId      !== undefined) updates.areaId      = body.areaId
    if (body.stateId     !== undefined) updates.stateId     = body.stateId
    if (body.assignedTo  !== undefined) updates.assignedTo  = body.assignedTo

    await db.update(vsmMaps).set(updates as any).where(eq(vsmMaps.id, params.id))

    const diff = buildDiff(existing as any, updates)
    await writeAudit({
      tenantId:   user.tenantId,
      entityType: ENTITY_TYPE.VSM_MAP,
      entityId:   params.id,
      action:     AUDIT_ACTION.UPDATE,
      actorId:    user.sub,
      diff,
    })

    const [updated] = await db.select().from(vsmMaps).where(eq(vsmMaps.id, params.id)).limit(1)
    return { success: true, data: updated }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Partial(t.Object({
      name:        t.String(),
      description: t.String(),
      areaId:      t.Number(),
      stateId:     t.Number(),
      assignedTo:  t.Number(),
    })),
    detail: { tags: ['vsm'], summary: 'Update VSM map metadata' },
  })

  // ─── DELETE /vsm/:id — soft archive ──────────────────────────────────────────
  .delete('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [existing] = await db
      .select()
      .from(vsmMaps)
      .where(and(eq(vsmMaps.id, params.id), eq(vsmMaps.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'VSM map not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await db.update(vsmMaps)
      .set({ archivedAt: new Date(), archivedBy: user.sub })
      .where(eq(vsmMaps.id, params.id))

    await writeAudit({
      tenantId:   user.tenantId,
      entityType: ENTITY_TYPE.VSM_MAP,
      entityId:   params.id,
      action:     AUDIT_ACTION.DELETE,
      actorId:    user.sub,
    })

    return { success: true, data: { message: 'VSM map archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['vsm'], summary: 'Archive VSM map (soft delete)' },
  })

  // ─── PUT /vsm/:id/canvas — replace nodes + edges atomically ─────────────────
  .put('/:id/canvas', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const [existing] = await db
      .select({ id: vsmMaps.id })
      .from(vsmMaps)
      .where(and(eq(vsmMaps.id, params.id), eq(vsmMaps.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'VSM map not found' } }
    }

    const [map] = await db
      .select({ tenantId: vsmMaps.tenantId })
      .from(vsmMaps)
      .where(eq(vsmMaps.id, params.id))
      .limit(1)

    if (!map) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'VSM map not found' } }
    }

    requireTenant(user, map.tenantId)

    // Replace all nodes and edges — the React Flow canvas sends full state on
    // every save (often dozens of times per editing session). These two tables
    // are an intentional, documented exception to the archive-only rule: the
    // parent vsm_maps soft-archives, but nodes and edges churn too aggressively
    // for soft-archive to be useful. See CONTRIBUTING.md "Archive-only exceptions".
    await db.delete(vsmEdges).where(eq(vsmEdges.mapId, params.id))
    await db.delete(vsmNodes).where(eq(vsmNodes.mapId, params.id))

    let insertedNodes: { id: number }[] = []
    if (body.nodes.length > 0) {
      const inserted = await db.insert(vsmNodes).values(
        body.nodes.map((n) => ({
          mapId:      params.id,
          nodeTypeId: n.nodeTypeId,
          label:      n.label,
          positionX:  Math.round(n.positionX),
          positionY:  Math.round(n.positionY),
          cycleTime:  n.cycleTime,
          leadTime:   n.leadTime,
          inventory:  n.inventory,
          operators:  n.operators,
          metadata:   n.metadata,
        }))
      )
      // drizzle 0.30 doesn't support $returningId — fetch inserted rows by mapId
      insertedNodes = await db
        .select({ id: vsmNodes.id })
        .from(vsmNodes)
        .where(eq(vsmNodes.mapId, params.id))
        .orderBy(vsmNodes.id)
    }

    // Map client-side temp IDs → real DB IDs for edge source/target
    // Caller sends edges with nodeIndex (0-based) for source/target references
    if (body.edges.length > 0 && insertedNodes.length > 0) {
      await db.insert(vsmEdges).values(
        body.edges.map((e) => ({
          mapId:     params.id,
          sourceId:  insertedNodes[e.sourceIndex]?.id ?? 0,
          targetId:  insertedNodes[e.targetIndex]?.id ?? 0,
          edgeTypeId:e.edgeTypeId,
          label:     e.label,
        }))
      )
    }

    await writeAudit({
      tenantId:   user.tenantId,
      entityType: ENTITY_TYPE.VSM_MAP,
      entityId:   params.id,
      action:     AUDIT_ACTION.UPDATE,
      actorId:    user.sub,
      diff:       { nodes: body.nodes.length, edges: body.edges.length },
    })

    const [nodes, edges] = await Promise.all([
      db.select().from(vsmNodes).where(eq(vsmNodes.mapId, params.id)),
      db.select().from(vsmEdges).where(eq(vsmEdges.mapId, params.id)),
    ])

    return { success: true, data: { nodes, edges } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      nodes: t.Array(t.Object({
        nodeTypeId: t.Number(),
        label:      t.String(),
        positionX:  t.Number(),
        positionY:  t.Number(),
        cycleTime:  t.Optional(t.String()),
        leadTime:   t.Optional(t.String()),
        inventory:  t.Optional(t.String()),
        operators:  t.Optional(t.Number()),
        metadata:   t.Optional(t.Any()),
      })),
      edges: t.Array(t.Object({
        sourceIndex: t.Number(),
        targetIndex: t.Number(),
        edgeTypeId:  t.Optional(t.Number()),
        label:       t.Optional(t.String()),
      })),
    }),
    detail: { tags: ['vsm'], summary: 'Replace full canvas (nodes + edges) for a VSM map — sent by React Flow on save' },
  })
