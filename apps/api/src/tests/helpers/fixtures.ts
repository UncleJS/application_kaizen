/**
 * Lookup ID fixtures — resolved once per test run and cached.
 * Avoids hard-coding database IDs in tests by fetching them from the live API.
 */

import { apiGet } from './client'
import { loginAsAdmin } from './auth'

type LkpRow = { id: number; code: string; label: string }

type Fixtures = {
  // lkp_status — first 'open' status
  openStatusId:   number
  closedStatusId: number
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
}

let _cache: Fixtures | null = null

export async function getFixtures(): Promise<Fixtures> {
  if (_cache) return _cache

  const token = await loginAsAdmin()

  const [statuses, priorities, itemTypes, wasteTypes, rcaMethods, benefitTypes] = await Promise.all([
    apiGet<LkpRow[]>('/lkp/statuses',      token),
    apiGet<LkpRow[]>('/lkp/priorities',    token),
    apiGet<LkpRow[]>('/lkp/item-types',    token),
    apiGet<LkpRow[]>('/lkp/waste-types',   token),
    apiGet<LkpRow[]>('/lkp/rca-methods',   token),
    apiGet<LkpRow[]>('/lkp/benefit-types', token),
  ])

  const statusList   = statuses.body.data    ?? []
  const priorityList = priorities.body.data  ?? []
  const itemTypeList = itemTypes.body.data   ?? []
  const wasteTypeList = wasteTypes.body.data ?? []
  const rcaMethodList = rcaMethods.body.data ?? []
  const benefitTypeList = benefitTypes.body.data ?? []

  const findByCode = (list: LkpRow[], code: string) => {
    const row = list.find(r => r.code?.toLowerCase() === code.toLowerCase())
    if (!row) throw new Error(`Fixture not found: code='${code}' in list [${list.map(r=>r.code).join(', ')}]`)
    return row.id
  }

  _cache = {
    openStatusId:        findByCode(statusList,   'open'),
    closedStatusId:      findByCode(statusList,   'closed'),
    highPriorityId:      findByCode(priorityList, 'high'),
    mediumPriorityId:    findByCode(priorityList, 'medium'),
    defaultItemTypeId:   itemTypeList[0]?.id    ?? 1,
    defaultWasteTypeId:  wasteTypeList[0]?.id   ?? 1,
    defaultRcaMethodId:  rcaMethodList[0]?.id   ?? 1,
    defaultBenefitTypeId: benefitTypeList[0]?.id ?? 1,
    tenantId:            Number(process.env.TEST_TENANT_ID ?? 1),
  }

  return _cache
}

/** Reset fixtures cache — useful if tests mutate lookup tables */
export function resetFixtures(): void {
  _cache = null
}
