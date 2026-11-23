import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { vsmMaps, vsmNodes, vsmEdges } from '@kaizen/db'
import { eq, and, desc, isNull, count } from 'drizzle-orm'
import { AUDIT_ACTION, ENTITY_TYPE, ROLE } from '@kaizen/shared'
import { validateTenantRefs, failValidation } from '../lib/validators'
import { areVsmEdgeTypeIds, areVsmNodeTypeIds, isVsmMapStateId } from '../lib/tenant-validation'
import { pageInfo, pageQuery, readPage } from '../lib/pagination'
import {
  emptyUpdate,
  guardedUpdate,
  hasUpdateFields,
  lockForWrite,
  missingExpectedUpdatedAt,
  nextUpdatedAt,
  parseExpectedUpdatedAt,
  writeConflictResponse,
} from '../lib/concurrency'

/** Per-node cap on the JSON metadata blob (serialised length). */
const MAX_NODE_METADATA_BYTES = 8 * 1024

export const vsmRoutes = new Elysia({ prefix: '/vsm' })
  .use(authGuard)

  // ─── GET /vsm ─────────────────────────────────────────────────────────────────
  .get('/', async ({ user, query }) => {
    const { page, pageSize, offset } = readPage(query)
    const where = and(eq(vsmMaps.tenantId, user.tenantId), isNull(vsmMaps.archivedAt))
    const [rows, [{ total }]] = [
      await db
        .select()
        .from(vsmMaps)
        .where(where)
        .orderBy(desc(vsmMaps.updatedAt), desc(vsmMaps.id))
        .limit(pageSize)
        .offset(offset),
      await db.select({ total: count() }).from(vsmMaps).where(where),
    ]

    return { success: true, data: rows, pagination: pageInfo(page, pageSize, total) }
  }, {
    query: t.Object(pageQuery),
    detail: { tags: ['vsm'], summary: 'List VSM maps for tenant (paginated)' },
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
      db.select().from(vsmNodes).where(and(eq(vsmNodes.mapId, params.id), isNull(vsmNodes.archivedAt))),
      db.select().from(vsmEdges).where(and(eq(vsmEdges.mapId, params.id), isNull(vsmEdges.archivedAt))),
    ])

    return { success: true, data: { ...row, nodes, edges } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['vsm'], summary: 'Get VSM map with all nodes and edges' },
  })

  // ─── POST /vsm ────────────────────────────────────────────────────────────────
  .post('/', async ({ user, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    const err = await validateTenantRefs(user.tenantId, {
      assignedTo: body.assignedTo,
      areaId:     body.areaId,
    })
    if (err) return failValidation(set, err)
    if (!(await isVsmMapStateId(body.stateId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATE', message: 'Map state not found' } }
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(vsmMaps, {
        tenantId:    user.tenantId,
        name:        body.name,
        description: body.description,
        areaId:      body.areaId,
        stateId:     body.stateId,
        assignedTo:  body.assignedTo,
        createdBy:   user.sub,
      })

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.VSM_MAP,
        entityId:   id,
        action:     AUDIT_ACTION.INSERT,
        actorId:    user.sub,
      })
      return id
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
    if (!hasUpdateFields(body)) return emptyUpdate(set)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)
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

    const refErr = await validateTenantRefs(user.tenantId, {
      assignedTo: body.assignedTo,
      areaId:     body.areaId,
    })
    if (refErr) return failValidation(set, refErr)
    if (body.stateId !== undefined && !(await isVsmMapStateId(body.stateId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATE', message: 'Map state not found' } }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    if (body.name        !== undefined) updates.name        = body.name
    if (body.description !== undefined) updates.description = body.description
    if (body.areaId      !== undefined) updates.areaId      = body.areaId
    if (body.stateId     !== undefined) updates.stateId     = body.stateId
    if (body.assignedTo  !== undefined) updates.assignedTo  = body.assignedTo

    try {
      const updated = await guardedUpdate<typeof vsmMaps.$inferSelect>({
        table:    vsmMaps,
        id:       params.id,
        tenantId: user.tenantId,
        expected,
        label:    'VSM map',
        updates,
        audit: (before, values) => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.VSM_MAP,
          entityId:   params.id,
          action:     AUDIT_ACTION.UPDATE,
          actorId:    user.sub,
          diff:       buildDiff(before as any, values),
        }),
      })
      return { success: true, data: updated }
    } catch (err) {
      return writeConflictResponse(err, set)
    }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Partial(t.Object({
      name:        t.String(),
      description: t.String(),
      areaId:      t.Number(),
      stateId:     t.Number(),
      assignedTo:  t.Number(),
      expectedUpdatedAt: t.String(),
    })),
    detail: { tags: ['vsm'], summary: 'Update VSM map metadata (requires expectedUpdatedAt)' },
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

    await withTransaction(async () => {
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
    })

    return { success: true, data: { message: 'VSM map archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['vsm'], summary: 'Archive VSM map (soft delete)' },
  })

  // ─── PUT /vsm/:id/canvas — replace nodes + edges atomically ─────────────────
  .put('/:id/canvas', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)

    const [map] = await db
      .select({ id: vsmMaps.id, tenantId: vsmMaps.tenantId })
      .from(vsmMaps)
      .where(and(eq(vsmMaps.id, params.id), eq(vsmMaps.tenantId, user.tenantId)))
      .limit(1)

    if (!map) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'VSM map not found' } }
    }

    requireTenant(user, map.tenantId)

    for (const node of body.nodes) {
      if (node.metadata !== undefined && Buffer.byteLength(JSON.stringify(node.metadata ?? null), "utf8") > MAX_NODE_METADATA_BYTES) {
        set.status = 422
        return {
          success: false,
          error: { code: 'METADATA_TOO_LARGE', message: `Node metadata can be at most ${MAX_NODE_METADATA_BYTES} bytes of JSON` },
        }
      }
    }

    if (body.nodes.length > 500 || body.edges.length > 1000) {
      set.status = 422
      return { success: false, error: { code: 'CANVAS_TOO_LARGE', message: 'A map can hold 500 nodes and 1000 edges' } }
    }

    const nodeCount = body.nodes.length
    for (const edge of body.edges) {
      const sourceOk = Number.isInteger(edge.sourceIndex) && edge.sourceIndex >= 0 && edge.sourceIndex < nodeCount
      const targetOk = Number.isInteger(edge.targetIndex) && edge.targetIndex >= 0 && edge.targetIndex < nodeCount
      if (!sourceOk || !targetOk) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_EDGE', message: 'Edge endpoints must reference a node in this canvas' } }
      }
    }

    if (!(await areVsmNodeTypeIds(body.nodes.map((n) => n.nodeTypeId)))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_NODE_TYPE', message: 'Node type not found' } }
    }
    const edgeTypeIds = body.edges.flatMap((e) => e.edgeTypeId === undefined ? [] : [e.edgeTypeId])
    if (!(await areVsmEdgeTypeIds(edgeTypeIds))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_EDGE_TYPE', message: 'Edge type not found' } }
    }

    let mapAfter: typeof vsmMaps.$inferSelect | undefined
    try {
      await withTransaction(async () => {
        const locked = await lockForWrite<typeof vsmMaps.$inferSelect>(
          vsmMaps,
          and(eq(vsmMaps.id, params.id), eq(vsmMaps.tenantId, user.tenantId)),
          expected,
          'VSM map',
        )

        // Archive the previous canvas instead of deleting it (no hard deletes).
        const archived = { archivedAt: new Date(), archivedBy: user.sub }
        await db.update(vsmEdges).set(archived)
          .where(and(eq(vsmEdges.mapId, params.id), isNull(vsmEdges.archivedAt)))
        await db.update(vsmNodes).set(archived)
          .where(and(eq(vsmNodes.mapId, params.id), isNull(vsmNodes.archivedAt)))

        let insertedNodes: { id: number }[] = []
        if (body.nodes.length > 0) {
          await db.insert(vsmNodes).values(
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
          insertedNodes = await db
            .select({ id: vsmNodes.id })
            .from(vsmNodes)
            .where(and(eq(vsmNodes.mapId, params.id), isNull(vsmNodes.archivedAt)))
            .orderBy(vsmNodes.id)
        }

        if (body.edges.length > 0) {
          await db.insert(vsmEdges).values(
            body.edges.map((e) => ({
              mapId:      params.id,
              sourceId:   insertedNodes[e.sourceIndex].id,
              targetId:   insertedNodes[e.targetIndex].id,
              edgeTypeId: e.edgeTypeId,
              label:      e.label,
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

        // The canvas is part of the map's version: bump updatedAt so the next
        // save (canvas or metadata) must carry the new value.
        await db.update(vsmMaps)
          .set({ updatedBy: user.sub, updatedAt: nextUpdatedAt(locked.updatedAt) })
          .where(eq(vsmMaps.id, params.id))
        ;[mapAfter] = await db.select().from(vsmMaps).where(eq(vsmMaps.id, params.id)).limit(1)
      })
    } catch (err) {
      return writeConflictResponse(err, set)
    }

    const [nodes, edges] = await Promise.all([
      db.select().from(vsmNodes).where(and(eq(vsmNodes.mapId, params.id), isNull(vsmNodes.archivedAt))),
      db.select().from(vsmEdges).where(and(eq(vsmEdges.mapId, params.id), isNull(vsmEdges.archivedAt))),
    ])

    return { success: true, data: { ...mapAfter, nodes, edges } }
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
      }), { maxItems: 500 }),
      edges: t.Array(t.Object({
        sourceIndex: t.Number(),
        targetIndex: t.Number(),
        edgeTypeId:  t.Optional(t.Number()),
        label:       t.Optional(t.String()),
      }), { maxItems: 1000 }),
      // Required: the handler answers 422 VALIDATION_ERROR (contract error shape)
      // when it is missing or not ISO 8601, so the schema leaves it optional.
      expectedUpdatedAt: t.Optional(t.String()),
    }),
    detail: { tags: ['vsm'], summary: 'Replace full canvas (nodes + edges) for a VSM map — sent by React Flow on save' },
  })
