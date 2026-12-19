import { db } from './db'
import {
  users,
  teams,
  processAreas,
  items,
  rca,
  kaizenEvents,
  lkpStatus,
  lkpItemType,
  lkpCategory,
  lkpBenefitType,
  lkpRcaMethod,
  lkpRcaCategory,
  lkpWasteType,
  lkpPriority,
  lkpImpact,
  lkpLikelihood,
  lkpSPillar,
  lkpVsmNodeType,
  lkpVsmEdgeType,
  lkpVsmMapState,
} from '@kaizen/db'
import { and, eq, inArray, isNull, or } from 'drizzle-orm'

export async function isActiveTenantMember(tenantId: number, userId: number): Promise<boolean> {
  const [member] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(
      eq(users.id,       userId),
      eq(users.tenantId, tenantId),
      eq(users.isActive, true),
      isNull(users.archivedAt),
    ))
    .limit(1)

  return Boolean(member)
}

export async function isTenantTeam(tenantId: number, teamId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: teams.id })
    .from(teams)
    .where(and(
      eq(teams.id, teamId),
      eq(teams.tenantId, tenantId),
      isNull(teams.archivedAt),
    ))
    .limit(1)

  return Boolean(row)
}

export async function isTenantArea(tenantId: number, areaId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: processAreas.id })
    .from(processAreas)
    .where(and(
      eq(processAreas.id, areaId),
      eq(processAreas.tenantId, tenantId),
      isNull(processAreas.archivedAt),
    ))
    .limit(1)

  return Boolean(row)
}

export async function statusForEntity(
  statusId: number,
  entityType: string,
): Promise<{ id: number; code: string } | null> {
  const [row] = await db
    .select({ id: lkpStatus.id, code: lkpStatus.code })
    .from(lkpStatus)
    .where(and(
      eq(lkpStatus.id, statusId),
      eq(lkpStatus.entityType, entityType),
      eq(lkpStatus.isActive, true),
    ))
    .limit(1)

  return row ?? null
}

/** The active status id for `code` on `entityType`, or null if none is seeded. */
export async function statusIdForCode(
  code: string,
  entityType: string,
): Promise<number | null> {
  const [row] = await db
    .select({ id: lkpStatus.id })
    .from(lkpStatus)
    .where(and(
      eq(lkpStatus.code, code),
      eq(lkpStatus.entityType, entityType),
      eq(lkpStatus.isActive, true),
    ))
    .limit(1)

  return row?.id ?? null
}

export async function isItemStatusId(statusId: number): Promise<boolean> {
  return Boolean(await statusForEntity(statusId, 'item'))
}

export async function isWasteTypeId(wasteTypeId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: lkpWasteType.id })
    .from(lkpWasteType)
    .where(and(
      eq(lkpWasteType.id, wasteTypeId),
      eq(lkpWasteType.isActive, true),
    ))
    .limit(1)

  return Boolean(row)
}

export async function isRcaCategoryId(categoryId: number, tenantId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: lkpRcaCategory.id })
    .from(lkpRcaCategory)
    .where(and(
      eq(lkpRcaCategory.id, categoryId),
      eq(lkpRcaCategory.isActive, true),
      or(isNull(lkpRcaCategory.tenantId), eq(lkpRcaCategory.tenantId, tenantId)),
    ))
    .limit(1)

  return Boolean(row)
}

export async function isItemTypeId(itemTypeId: number, tenantId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: lkpItemType.id })
    .from(lkpItemType)
    .where(and(
      eq(lkpItemType.id, itemTypeId),
      eq(lkpItemType.isActive, true),
      or(isNull(lkpItemType.tenantId), eq(lkpItemType.tenantId, tenantId)),
    ))
    .limit(1)

  return Boolean(row)
}

export async function isBenefitTypeId(benefitTypeId: number, tenantId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: lkpBenefitType.id })
    .from(lkpBenefitType)
    .where(and(
      eq(lkpBenefitType.id, benefitTypeId),
      eq(lkpBenefitType.isActive, true),
      or(isNull(lkpBenefitType.tenantId), eq(lkpBenefitType.tenantId, tenantId)),
    ))
    .limit(1)

  return Boolean(row)
}

export async function isRcaMethodId(methodId: number, tenantId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: lkpRcaMethod.id })
    .from(lkpRcaMethod)
    .where(and(
      eq(lkpRcaMethod.id, methodId),
      eq(lkpRcaMethod.isActive, true),
      or(isNull(lkpRcaMethod.tenantId), eq(lkpRcaMethod.tenantId, tenantId)),
    ))
    .limit(1)

  return Boolean(row)
}

export async function isCategoryIdForTenant(categoryId: number, tenantId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: lkpCategory.id })
    .from(lkpCategory)
    .where(and(
      eq(lkpCategory.id, categoryId),
      eq(lkpCategory.isActive, true),
      or(isNull(lkpCategory.tenantId), eq(lkpCategory.tenantId, tenantId)),
    ))
    .limit(1)

  return Boolean(row)
}

export async function areSPillarIds(ids: number[]): Promise<boolean> {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return true
  const found = await db
    .select({ id: lkpSPillar.id })
    .from(lkpSPillar)
    .where(and(inArray(lkpSPillar.id, unique), eq(lkpSPillar.isActive, true)))
  return found.length === unique.length
}

export async function areVsmNodeTypeIds(ids: number[]): Promise<boolean> {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return true
  const found = await db
    .select({ id: lkpVsmNodeType.id })
    .from(lkpVsmNodeType)
    .where(inArray(lkpVsmNodeType.id, unique))
  return found.length === unique.length
}

export async function areVsmEdgeTypeIds(ids: number[]): Promise<boolean> {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return true
  const found = await db
    .select({ id: lkpVsmEdgeType.id })
    .from(lkpVsmEdgeType)
    .where(inArray(lkpVsmEdgeType.id, unique))
  return found.length === unique.length
}

export async function isVsmMapStateId(stateId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: lkpVsmMapState.id })
    .from(lkpVsmMapState)
    .where(eq(lkpVsmMapState.id, stateId))
    .limit(1)
  return Boolean(row)
}

export async function isPriorityId(priorityId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: lkpPriority.id })
    .from(lkpPriority)
    .where(and(eq(lkpPriority.id, priorityId), eq(lkpPriority.isActive, true)))
    .limit(1)

  return Boolean(row)
}

export async function isImpactId(impactId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: lkpImpact.id })
    .from(lkpImpact)
    .where(and(eq(lkpImpact.id, impactId), eq(lkpImpact.isActive, true)))
    .limit(1)

  return Boolean(row)
}

export async function isTenantItem(tenantId: number, itemId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: items.id })
    .from(items)
    .where(and(eq(items.id, itemId), eq(items.tenantId, tenantId), isNull(items.archivedAt)))
    .limit(1)
  return Boolean(row)
}

export async function isTenantRca(tenantId: number, rcaId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: rca.id })
    .from(rca)
    .where(and(eq(rca.id, rcaId), eq(rca.tenantId, tenantId), isNull(rca.archivedAt)))
    .limit(1)
  return Boolean(row)
}

export async function isTenantEvent(tenantId: number, eventId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: kaizenEvents.id })
    .from(kaizenEvents)
    .where(and(
      eq(kaizenEvents.id, eventId),
      eq(kaizenEvents.tenantId, tenantId),
      isNull(kaizenEvents.archivedAt),
    ))
    .limit(1)
  return Boolean(row)
}

export async function isLikelihoodId(likelihoodId: number): Promise<boolean> {
  const [row] = await db
    .select({ id: lkpLikelihood.id })
    .from(lkpLikelihood)
    .where(and(eq(lkpLikelihood.id, likelihoodId), eq(lkpLikelihood.isActive, true)))
    .limit(1)

  return Boolean(row)
}
