/**
 * Lookup ID fixtures — resolved once per test run and cached.
 * Avoids hard-coding database IDs in tests by fetching them from the live API.
 */

import { apiGet } from './client'
import { loginAsAdmin } from './auth'

type LkpRow = { id: number; code: string; label: string }

type Fixtures = {
  // lkp_status(item)
  openStatusId:   number
  submittedStatusId: number
  closedStatusId: number
  actionStatusId: number
  rcaStatusId: number
  a3StatusId: number
  kaizenStatusId: number
  auditRunStatusId: number
  // lkp_priority
  highPriorityId:   number
  mediumPriorityId: number
  // lkp_item_type
  defaultItemTypeId: number
  // lkp_waste_type
  defaultWasteTypeId: number
  // lkp_rca_method
  defaultRcaMethodId: number
  // lkp_benefit_type
  defaultBenefitTypeId: number
  // tenant & user IDs from env
  tenantId: number
  assignedUserId: number
}

let _cache: Fixtures | null = null

export async function getFixtures(): Promise<Fixtures> {
  if (_cache) return _cache

  const token = await loginAsAdmin()

  const [statuses, actionStatuses, rcaStatuses, a3Statuses, kaizenStatuses, auditRunStatuses, priorities, itemTypes, wasteTypes, rcaMethods, benefitTypes, users] = await Promise.all([
    apiGet<LkpRow[]>('/lookups/statuses?entityType=item', token),
    apiGet<LkpRow[]>('/lookups/statuses?entityType=action', token),
    apiGet<LkpRow[]>('/lookups/statuses?entityType=rca', token),
    apiGet<LkpRow[]>('/lookups/statuses?entityType=a3', token),
    apiGet<LkpRow[]>('/lookups/statuses?entityType=kaizen_event', token),
    apiGet<LkpRow[]>('/lookups/statuses?entityType=audit_run', token),
    apiGet<LkpRow[]>('/lookups/priorities',               token),
    apiGet<LkpRow[]>('/lookups/item-types',               token),
    apiGet<LkpRow[]>('/lookups/waste-types',              token),
    apiGet<LkpRow[]>('/lookups/rca-methods',              token),
    apiGet<LkpRow[]>('/lookups/benefit-types',            token),
    apiGet<Array<{ id: number }>>('/lookups/users',       token),
  ])

  const statusList   = statuses.body.data    ?? []
  const priorityList = priorities.body.data  ?? []
  const itemTypeList = itemTypes.body.data   ?? []
  const wasteTypeList = wasteTypes.body.data ?? []
  const rcaMethodList = rcaMethods.body.data ?? []
  const benefitTypeList = benefitTypes.body.data ?? []
  const userList = users.body.data ?? []

  const findByCode = (list: LkpRow[], code: string) => {
    const row = list.find(r => r.code?.toLowerCase() === code.toLowerCase())
    if (!row) throw new Error(`Fixture not found: code='${code}' in list [${list.map(r=>r.code).join(', ')}]`)
    return row.id
  }

  _cache = {
    openStatusId:        findByCode(statusList,   'draft'),
    submittedStatusId:   findByCode(statusList,   'submitted'),
    closedStatusId:      findByCode(statusList,   'closed'),
    actionStatusId:      actionStatuses.body.data?.[0]?.id ?? 0,
    rcaStatusId:         findByCode(rcaStatuses.body.data ?? [], 'draft'),
    a3StatusId:          findByCode(a3Statuses.body.data ?? [], 'draft'),
    kaizenStatusId:      findByCode(kaizenStatuses.body.data ?? [], 'planned'),
    auditRunStatusId:    findByCode(auditRunStatuses.body.data ?? [], 'scheduled'),
    highPriorityId:      findByCode(priorityList, 'high'),
    mediumPriorityId:    findByCode(priorityList, 'medium'),
    defaultItemTypeId:   itemTypeList[0]?.id    ?? 1,
    defaultWasteTypeId:  wasteTypeList[0]?.id   ?? 1,
    defaultRcaMethodId:  rcaMethodList[0]?.id   ?? 1,
    defaultBenefitTypeId: benefitTypeList[0]?.id ?? 1,
    tenantId:            Number(process.env.TEST_TENANT_ID ?? 1),
    assignedUserId:      userList[0]?.id ?? 1,
  }

  return _cache
}

/** Reset fixtures cache — useful if tests mutate lookup tables */
export function resetFixtures(): void {
  _cache = null
}
