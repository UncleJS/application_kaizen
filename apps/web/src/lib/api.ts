const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:14851'

// ─── Shared response shapes ────────────────────────────────────────────────────
export type ApiResponse<T = unknown> = { success: true; data: T }
export type ApiList<T = Record<string, unknown>> = ApiResponse<T[]> & {
  pagination?: { page: number; pageSize: number; total: number; totalPages: number }
}

export function unwrapPagination(res: unknown): { page: number; totalPages: number } {
  if (!res || typeof res !== 'object') return { page: 1, totalPages: 1 }
  const pagination = (res as { pagination?: { page?: number; totalPages?: number } }).pagination
  const totalPages = Math.max(1, pagination?.totalPages ?? 1)
  const page = Math.min(totalPages, Math.max(1, pagination?.page ?? 1))
  return { page, totalPages }
}
export type ApiRecord = ApiResponse<Record<string, unknown>>

/**
 * Throw if the response is a `{ success: false, error: { code, message } }`
 * envelope. Returns the parsed envelope object on success so callers can pull
 * `.data` from it. The `request()` helper already throws on HTTP errors, so
 * this catches malformed-but-200 responses from the API.
 */
function assertOk(res: unknown): { data?: unknown } {
  if (res == null) return {}
  if (typeof res !== 'object') {
    throw new Error('API response is not an object')
  }
  const env = res as { success?: boolean; data?: unknown; error?: { code?: string; message?: string } }
  if (env.success === false) {
    throw new Error(env.error?.message ?? env.error?.code ?? 'API returned success: false')
  }
  return env
}

/** Extract the .data array from an API response. Throws on success:false. */
export function unwrapList(res: unknown): Record<string, unknown>[] {
  const env = assertOk(res)
  if (!Array.isArray(env.data)) return []
  return env.data as Record<string, unknown>[]
}

/** Extract the .data record from an API response. Throws on success:false. */
export function unwrapRecord(res: unknown): Record<string, unknown> {
  const env = assertOk(res)
  if (!env.data || typeof env.data !== 'object' || Array.isArray(env.data)) return {}
  return env.data as Record<string, unknown>
}

// ─── Session-expired callback registry ───────────────────────────────────────
// The AuthProvider registers a callback at mount; api.ts invokes it on any
// 401 from a non-login endpoint instead of hard-redirecting the window. The
// provider then transitions to `unauthenticated` and the router shows the
// login screen, preserving any in-progress form state in other tabs.
type SessionExpiredHandler = () => void
let sessionExpiredHandler: SessionExpiredHandler | null = null

export function onSessionExpired(handler: SessionExpiredHandler | null): void {
  sessionExpiredHandler = handler
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown }

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { body, ...rest } = opts
  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...rest.headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  const data = await res.json().catch(() => null)

  if (res.status === 401) {
    // On auth login endpoint — return the error to the caller (don't notify)
    if (path === '/auth/login') {
      throw new Error(data?.error?.message ?? 'Invalid credentials')
    }
    // On all other endpoints — notify the AuthProvider so it can transition
    // the app to the unauthenticated state. The session cookie is httpOnly;
    // the server clears it on logout.
    sessionExpiredHandler?.()
    throw new Error('Unauthorized')
  }

  if (!res.ok) {
    throw new Error(data?.error?.message ?? `HTTP ${res.status}`)
  }
  return data
}

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const api = {
  auth: {
    login:  (email: string, password: string, tenantId: number) =>
      request<{ success: true; data: { token: string; user: { sub: number; email: string; tenantId: number; tenantName: string; roleCode: string; firstName: string; lastName: string; isSuperAdmin: boolean }; expiresIn: number } }>('/auth/login', {
        method: 'POST', body: { email, password, tenantId },
      }),
    logout: () => request('/auth/logout', { method: 'POST' }),
    me:     () => request<{ success: true; data: unknown }>('/auth/me'),
  },

  // ─── Tenants ───────────────────────────────────────────────────────────────
  tenants: {
    listPublic: () => request<{ success: true; data: { id: number; name: string; slug: string }[] }>('/tenants/public'),
    bySlug: (slug: string) => request<{ success: true; data: { id: number; name: string; slug: string } }>(`/tenants/by-slug/${encodeURIComponent(slug)}`),
    list:   (params?: Record<string, string | number>) =>
      request<ApiList>('/tenants' + (params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : '')),
    get:    (id: number) => request<ApiRecord>(`/tenants/${id}`),
    create: (body: unknown) => request<ApiList>('/tenants', { method: 'POST', body }),
    update: (id: number, body: unknown) => request<ApiList>(`/tenants/${id}`, { method: 'PATCH', body }),
    archive:(id: number) => request<ApiList>(`/tenants/${id}`, { method: 'DELETE' }),
  },

  // ─── Users (admin-scoped; super_admin sees all tenants) ───────────────────
  users: {
    list:           () => request<ApiList>('/users'),
    get:            (id: number) => request<ApiRecord>(`/users/${id}`),
    create:         (body: unknown) => request<ApiList>('/users', { method: 'POST', body }),
    update:         (id: number, body: unknown) => request<ApiList>(`/users/${id}`, { method: 'PATCH', body }),
    updateRole:     (id: number, roleCode: string) => request<ApiList>(`/users/${id}/role`, { method: 'PATCH', body: { roleCode } }),
    assignTenant:   (id: number, tenantId: number) => request<ApiRecord>(`/users/${id}/tenant`, { method: 'PATCH', body: { tenantId } }),
    changePassword: (id: number, currentPassword: string | undefined, newPassword: string) =>
      request<ApiList>(`/users/${id}/password`, { method: 'PATCH', body: { currentPassword, newPassword } }),
    remove:         (id: number) => request<ApiList>(`/users/${id}`, { method: 'DELETE' }),
  },

  // ─── Lookups ───────────────────────────────────────────────────────────────
  lookups: {
    itemTypes:     () => request<ApiList>('/lookups/item-types'),
    categories:    () => request<ApiList>('/lookups/categories'),
    statuses:      (entityType: string) => request<ApiList>(`/lookups/statuses?entityType=${entityType}`),
    priorities:    () => request<ApiList>('/lookups/priorities'),
    impacts:       () => request<ApiList>('/lookups/impacts'),
    likelihoods:   () => request<ApiList>('/lookups/likelihoods'),
    rcaMethods:    () => request<ApiList>('/lookups/rca-methods'),
    rcaCategories: () => request<ApiList>('/lookups/rca-categories'),
    benefitTypes:  () => request<ApiList>('/lookups/benefit-types'),
    wasteTypes:    () => request<ApiList>('/lookups/waste-types'),
    roles:         () => request<ApiList>('/lookups/roles'),
    sPillars:      () => request<ApiList>('/lookups/s-pillars'),
    vsmNodeTypes:  () => request<ApiList>('/lookups/vsm-node-types'),
    vsmEdgeTypes:  () => request<ApiList>('/lookups/vsm-edge-types'),
    areas:         () => request<ApiList>('/lookups/areas'),
    teams:         () => request<ApiList>('/lookups/teams'),
    users:         () => request<ApiList>('/lookups/users'),
    vsmMapStates:  () => request<ApiList>('/lookups/vsm-map-states'),
    manage:     (table: string) => request<ApiList>(`/lookups/manage/${table}`),
    createRow:  (table: string, body: unknown) => request<ApiRecord>(`/lookups/manage/${table}`, { method: 'POST', body }),
    updateRow:  (table: string, id: number, body: unknown) => request<ApiRecord>(`/lookups/manage/${table}/${id}`, { method: 'PATCH', body }),
    archiveRow: (table: string, id: number) => request<ApiRecord>(`/lookups/manage/${table}/${id}`, { method: 'DELETE' }),
  },

  uploads: {
    auditPhoto: async (file: File): Promise<{ photoUrl: string }> => {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch(`${BASE}/uploads/audit-photo`, {
        method: 'POST',
        body: form,
        credentials: 'include',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || data?.success === false) {
        throw new Error(data?.error?.message ?? `HTTP ${res.status}`)
      }
      return data.data as { photoUrl: string }
    },
  },

  // ─── Items ─────────────────────────────────────────────────────────────────
  items: {
    list:           (params?: Record<string, string | number>) =>
      request<ApiList>('/items?' + new URLSearchParams(params as Record<string, string>).toString()),
    get:            (id: number) => request<ApiRecord>(`/items/${id}`),
    create:         (body: unknown) => request<ApiList>('/items', { method: 'POST', body }),
    update:         (id: number, body: unknown) => request<ApiList>(`/items/${id}`, { method: 'PATCH', body }),
    updateStatus:   (id: number, body: unknown) => request<ApiList>(`/items/${id}/status`, { method: 'PATCH', body }),
    archive:        (id: number) => request<ApiList>(`/items/${id}`, { method: 'DELETE' }),
    history:        (id: number) => request<ApiList>(`/items/${id}/history`),
  },

  // ─── Actions ───────────────────────────────────────────────────────────────
  actions: {
    list:         (params?: Record<string, string | number | boolean>) =>
      request<ApiList>('/actions?' + new URLSearchParams(params as Record<string, string>).toString()),
    get:          (id: number) => request<ApiRecord>(`/actions/${id}`),
    create:       (body: unknown) => request<ApiList>('/actions', { method: 'POST', body }),
    update:       (id: number, body: unknown) => request<ApiList>(`/actions/${id}`, { method: 'PATCH', body }),
    updateStatus: (id: number, body: unknown) => request<ApiList>(`/actions/${id}/status`, { method: 'PATCH', body }),
    archive:      (id: number) => request<ApiList>(`/actions/${id}`, { method: 'DELETE' }),
  },

  // ─── RCA ───────────────────────────────────────────────────────────────────
  rca: {
    list:            (params?: Record<string, string | number>) =>
      request<ApiList>('/rca?' + new URLSearchParams(params as Record<string, string>).toString()),
    get:             (id: number) => request<ApiRecord>(`/rca/${id}`),
    create:          (body: unknown) => request<ApiList>('/rca', { method: 'POST', body }),
    update:          (id: number, body: unknown) => request<ApiList>(`/rca/${id}`, { method: 'PATCH', body }),
    archive:         (id: number) => request<ApiList>(`/rca/${id}`, { method: 'DELETE' }),
    setWhys:         (id: number, body: unknown) => request<ApiList>(`/rca/${id}/whys`, { method: 'PUT', body }),
    setContributors: (id: number, body: unknown) => request<ApiList>(`/rca/${id}/contributors`, { method: 'PUT', body }),
  },

  // ─── Benefits ──────────────────────────────────────────────────────────────
  benefits: {
    list:    (params?: Record<string, string | number>) =>
      request<ApiList>('/benefits?' + new URLSearchParams(params as Record<string, string>).toString()),
    get:     (id: number) => request<ApiRecord>(`/benefits/${id}`),
    create:  (body: unknown) => request<ApiList>('/benefits', { method: 'POST', body }),
    update:  (id: number, body: unknown) => request<ApiList>(`/benefits/${id}`, { method: 'PATCH', body }),
    archive: (id: number) => request<ApiList>(`/benefits/${id}`, { method: 'DELETE' }),
  },

  // ─── Waste ─────────────────────────────────────────────────────────────────
  waste: {
    list:    (params?: Record<string, string | number>) =>
      request<ApiList>('/waste?' + new URLSearchParams(params as Record<string, string>).toString()),
    get:     (id: number) => request<ApiRecord>(`/waste/${id}`),
    create:  (body: unknown) => request<ApiList>('/waste', { method: 'POST', body }),
    update:  (id: number, body: unknown) => request<ApiList>(`/waste/${id}`, { method: 'PATCH', body }),
    archive: (id: number) => request<ApiList>(`/waste/${id}`, { method: 'DELETE' }),
  },

  // ─── Kaizen events ─────────────────────────────────────────────────────────
  kaizen: {
    list:       (params?: Record<string, string | number>) =>
      request<ApiList>('/kaizen-events?' + new URLSearchParams(params as Record<string, string>).toString()),
    get:        (id: number) => request<ApiRecord>(`/kaizen-events/${id}`),
    create:     (body: unknown) => request<ApiList>('/kaizen-events', { method: 'POST', body }),
    update:     (id: number, body: unknown) => request<ApiList>(`/kaizen-events/${id}`, { method: 'PATCH', body }),
    archive:    (id: number) => request<ApiList>(`/kaizen-events/${id}`, { method: 'DELETE' }),
    linkItems:  (id: number, itemIds: number[]) =>
      request<ApiList>(`/kaizen-events/${id}/items`, { method: 'POST', body: { itemIds } }),
    unlinkItem: (id: number, itemId: number) =>
      request<ApiList>(`/kaizen-events/${id}/items/${itemId}`, { method: 'DELETE' }),
  },

  // ─── A3 ────────────────────────────────────────────────────────────────────
  a3: {
    list:    (params?: Record<string, string | number>) =>
      request<ApiList>('/a3?' + new URLSearchParams(params as Record<string, string>).toString()),
    get:     (id: number) => request<ApiRecord>(`/a3/${id}`),
    create:  (body: unknown) => request<ApiList>('/a3', { method: 'POST', body }),
    update:  (id: number, body: unknown) => request<ApiList>(`/a3/${id}`, { method: 'PATCH', body }),
    archive: (id: number) => request<ApiList>(`/a3/${id}`, { method: 'DELETE' }),
  },

  // ─── KPIs ──────────────────────────────────────────────────────────────────
  kpis: {
    list:         (params?: Record<string, string | number>) =>
      request<ApiList>('/kpis?' + new URLSearchParams(params as Record<string, string>).toString()),
    get:          (id: number) => request<ApiRecord>(`/kpis/${id}`),
    create:       (body: unknown) => request<ApiList>('/kpis', { method: 'POST', body }),
    update:       (id: number, body: unknown) => request<ApiList>(`/kpis/${id}`, { method: 'PATCH', body }),
    archive:      (id: number) => request<ApiList>(`/kpis/${id}`, { method: 'DELETE' }),
    listEntries:  (id: number, params?: Record<string, string | number>) =>
      request<ApiList>(`/kpis/${id}/entries?` + new URLSearchParams(params as Record<string, string>).toString()),
    addEntry:     (id: number, body: unknown) => request<ApiList>(`/kpis/${id}/entries`, { method: 'POST', body }),
  },

  // ─── 5S Audit ──────────────────────────────────────────────────────────────
  audit: {
    templates: {
      list:    (params?: Record<string, string | number>) =>
        request<ApiList>('/audit-checklists/templates?' + new URLSearchParams(params as Record<string, string>).toString()),
      get:     (id: number) => request<ApiRecord>(`/audit-checklists/templates/${id}`),
      create:  (body: unknown) => request<ApiList>('/audit-checklists/templates', { method: 'POST', body }),
      update:  (id: number, body: unknown) => request<ApiList>(`/audit-checklists/templates/${id}`, { method: 'PATCH', body }),
      archive: (id: number) => request<ApiList>(`/audit-checklists/templates/${id}`, { method: 'DELETE' }),
    },
    runs: {
      list:    (params?: Record<string, string | number>) =>
        request<ApiList>('/audit-checklists/runs?' + new URLSearchParams(params as Record<string, string>).toString()),
      get:     (id: number) => request<ApiRecord>(`/audit-checklists/runs/${id}`),
      create:  (body: unknown) => request<ApiList>('/audit-checklists/runs', { method: 'POST', body }),
      update:  (id: number, body: unknown) =>
        request<ApiList>(`/audit-checklists/runs/${id}`, { method: 'PATCH', body }),
      backfill:(id: number) =>
        request<ApiRecord>(`/audit-checklists/runs/${id}/backfill-items`, { method: 'POST' }),
      score:   (id: number, body: unknown) =>
        request<ApiList>(`/audit-checklists/runs/${id}/score`, { method: 'PATCH', body }),
      archive: (id: number) => request<ApiList>(`/audit-checklists/runs/${id}`, { method: 'DELETE' }),
    },
  },

  // ─── VSM ───────────────────────────────────────────────────────────────────
  vsm: {
    list:       () => request<ApiList>('/vsm'),
    get:        (id: number) => request<ApiRecord>(`/vsm/${id}`),
    create:     (body: unknown) => request<ApiList>('/vsm', { method: 'POST', body }),
    update:     (id: number, body: unknown) => request<ApiList>(`/vsm/${id}`, { method: 'PATCH', body }),
    archive:    (id: number) => request<ApiList>(`/vsm/${id}`, { method: 'DELETE' }),
    saveCanvas: (id: number, body: unknown) => request<ApiList>(`/vsm/${id}/canvas`, { method: 'PUT', body }),
  },

  // ─── Dashboard ─────────────────────────────────────────────────────────────
  dashboard: {
    overview: () => request<ApiList>('/dashboard/overview'),
    stats:    (days?: number) => request<ApiList>(`/dashboard/stats${days ? `?days=${days}` : ''}`),
  },

  // ─── Areas (admin) ─────────────────────────────────────────────────────────
  areas: {
    list:    () => request<ApiList>('/areas'),
    create:  (body: unknown) => request<ApiList>('/areas', { method: 'POST', body }),
    update:  (id: number, body: unknown) => request<ApiList>(`/areas/${id}`, { method: 'PATCH', body }),
    archive: (id: number) => request<ApiList>(`/areas/${id}`, { method: 'DELETE' }),
  },

  // ─── Teams (admin) ─────────────────────────────────────────────────────────
  teams: {
    list:    () => request<ApiList>('/teams'),
    create:  (body: unknown) => request<ApiList>('/teams', { method: 'POST', body }),
    update:  (id: number, body: unknown) => request<ApiList>(`/teams/${id}`, { method: 'PATCH', body }),
    archive: (id: number) => request<ApiList>(`/teams/${id}`, { method: 'DELETE' }),
  },
}

async function listEveryPage(
  fetchPage: (page: number, pageSize: number) => Promise<ApiList>,
): Promise<ApiList> {
  const pageSize = 100
  const first = await fetchPage(1, pageSize)
  const rows = [...unwrapList(first)]
  const { totalPages } = unwrapPagination(first)
  for (let page = 2; page <= totalPages; page += 1) {
    rows.push(...unwrapList(await fetchPage(page, pageSize)))
  }
  return { success: true, data: rows }
}

/** Item pickers need every row, not the first page of 25. */
export function listAllItems(): Promise<ApiList> {
  return listEveryPage((page, pageSize) => api.items.list({ page, pageSize }))
}

/** An item detail shows every benefit, not the first page of 25. */
export function listAllBenefits(itemId: number): Promise<ApiList> {
  return listEveryPage((page, pageSize) => api.benefits.list({ page, pageSize, itemId }))
}

/** Template name lookups and the new-run select need every checklist. */
export function listAllTemplates(): Promise<ApiList> {
  return listEveryPage((page, pageSize) => api.audit.templates.list({ page, pageSize }))
}

/** Super-admin user forms need every tenant, not the first page of 25. */
export function listAllTenants(): Promise<ApiList> {
  return listEveryPage((page, pageSize) => api.tenants.list({ page, pageSize }))
}
