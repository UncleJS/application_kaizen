const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:14851'

// ─── Token storage (browser-only) ─────────────────────────────────────────────
const TOKEN_KEY = 'kaizen_token'

export const tokenStore = {
  get: (): string | null => {
    if (typeof window === 'undefined') return null
    return localStorage.getItem(TOKEN_KEY)
  },
  set: (token: string): void => {
    if (typeof window !== 'undefined') localStorage.setItem(TOKEN_KEY, token)
  },
  clear: (): void => {
    if (typeof window !== 'undefined') localStorage.removeItem(TOKEN_KEY)
  },
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown }

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { body, ...rest } = opts
  const token = tokenStore.get()
  const res = await fetch(`${BASE}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...rest.headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  const data = await res.json().catch(() => null)

  if (res.status === 401) {
    // On auth login endpoint — return the error to the caller (don't redirect)
    if (path === '/auth/login') {
      throw new Error(data?.error?.message ?? 'Invalid credentials')
    }
    // On all other endpoints — clear token and redirect to login
    tokenStore.clear()
    if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
      window.location.href = '/login'
    }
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
      request<{ success: true; data: { token: string; user: unknown } }>('/auth/login', {
        method: 'POST', body: { email, password, tenantId },
      }),
    logout: () => request('/auth/logout', { method: 'POST' }),
    me:     () => request<{ success: true; data: unknown }>('/auth/me'),
  },

  // ─── Tenants ───────────────────────────────────────────────────────────────
  tenants: {
    listPublic: () => request<{ success: true; data: { id: number; name: string; slug: string }[] }>('/tenants/public'),
    bySlug: (slug: string) => request<{ success: true; data: { id: number; name: string; slug: string } }>(`/tenants/by-slug/${encodeURIComponent(slug)}`),
    list:   () => request<any>('/tenants'),
    get:    (id: number) => request<any>(`/tenants/${id}`),
    create: (body: unknown) => request<any>('/tenants', { method: 'POST', body }),
    update: (id: number, body: unknown) => request<any>(`/tenants/${id}`, { method: 'PATCH', body }),
    archive:(id: number) => request<any>(`/tenants/${id}`, { method: 'DELETE' }),
  },

  // ─── Users (admin-scoped) ──────────────────────────────────────────────────
  users: {
    list:       () => request<any>('/users'),
    get:        (id: number) => request<any>(`/users/${id}`),
    create:     (body: unknown) => request<any>('/users', { method: 'POST', body }),
    update:     (id: number, body: unknown) => request<any>(`/users/${id}`, { method: 'PATCH', body }),
    updateRole:     (id: number, roleCode: string) => request<any>(`/users/${id}/role`, { method: 'PATCH', body: { roleCode } }),
    changePassword: (id: number, currentPassword: string | undefined, newPassword: string) =>
      request<any>(`/users/${id}/password`, { method: 'PATCH', body: { currentPassword, newPassword } }),
    remove:          (id: number) => request<any>(`/users/${id}`, { method: 'DELETE' }),
    tenants:         (id: number) => request<any>(`/users/${id}/tenants`),
    addTenant:       (id: number, tenantId: number, roleCode: string) =>
      request<any>(`/users/${id}/tenants`, { method: 'POST', body: { tenantId, roleCode } }),
    removeTenant:    (id: number, tenantId: number) =>
      request<any>(`/users/${id}/tenants/${tenantId}`, { method: 'DELETE' }),
  },

  // ─── Lookups ───────────────────────────────────────────────────────────────
  lookups: {
    itemTypes:     () => request<any>('/lookups/item-types'),
    categories:    () => request<any>('/lookups/categories'),
    statuses:      (entityType: string) => request<any>(`/lookups/statuses?entityType=${entityType}`),
    priorities:    () => request<any>('/lookups/priorities'),
    impacts:       () => request<any>('/lookups/impacts'),
    likelihoods:   () => request<any>('/lookups/likelihoods'),
    rcaMethods:    () => request<any>('/lookups/rca-methods'),
    rcaCategories: () => request<any>('/lookups/rca-categories'),
    benefitTypes:  () => request<any>('/lookups/benefit-types'),
    wasteTypes:    () => request<any>('/lookups/waste-types'),
    roles:         () => request<any>('/lookups/roles'),
    sPillars:      () => request<any>('/lookups/s-pillars'),
    vsmNodeTypes:  () => request<any>('/lookups/vsm-node-types'),
    vsmEdgeTypes:  () => request<any>('/lookups/vsm-edge-types'),
    areas:         () => request<any>('/lookups/areas'),
    teams:         () => request<any>('/lookups/teams'),
    users:         () => request<any>('/lookups/users'),
    vsmMapStates:  () => request<any>('/lookups/vsm-map-states'),
  },

  // ─── Items ─────────────────────────────────────────────────────────────────
  items: {
    list:           (params?: Record<string, string | number>) =>
      request<any>('/items?' + new URLSearchParams(params as any).toString()),
    get:            (id: number) => request<any>(`/items/${id}`),
    create:         (body: unknown) => request<any>('/items', { method: 'POST', body }),
    update:         (id: number, body: unknown) => request<any>(`/items/${id}`, { method: 'PATCH', body }),
    updateStatus:   (id: number, body: unknown) => request<any>(`/items/${id}/status`, { method: 'PATCH', body }),
    archive:        (id: number) => request<any>(`/items/${id}`, { method: 'DELETE' }),
    history:        (id: number) => request<any>(`/items/${id}/history`),
  },

  // ─── Actions ───────────────────────────────────────────────────────────────
  actions: {
    list:         (params?: Record<string, string | number | boolean>) =>
      request<any>('/actions?' + new URLSearchParams(params as any).toString()),
    get:          (id: number) => request<any>(`/actions/${id}`),
    create:       (body: unknown) => request<any>('/actions', { method: 'POST', body }),
    update:       (id: number, body: unknown) => request<any>(`/actions/${id}`, { method: 'PATCH', body }),
    updateStatus: (id: number, body: unknown) => request<any>(`/actions/${id}/status`, { method: 'PATCH', body }),
    archive:      (id: number) => request<any>(`/actions/${id}`, { method: 'DELETE' }),
  },

  // ─── RCA ───────────────────────────────────────────────────────────────────
  rca: {
    list:            (params?: Record<string, string | number>) =>
      request<any>('/rca?' + new URLSearchParams(params as any).toString()),
    get:             (id: number) => request<any>(`/rca/${id}`),
    create:          (body: unknown) => request<any>('/rca', { method: 'POST', body }),
    update:          (id: number, body: unknown) => request<any>(`/rca/${id}`, { method: 'PATCH', body }),
    archive:         (id: number) => request<any>(`/rca/${id}`, { method: 'DELETE' }),
    setWhys:         (id: number, body: unknown) => request<any>(`/rca/${id}/whys`, { method: 'PUT', body }),
    setContributors: (id: number, body: unknown) => request<any>(`/rca/${id}/contributors`, { method: 'PUT', body }),
  },

  // ─── Benefits ──────────────────────────────────────────────────────────────
  benefits: {
    list:    (params?: Record<string, string | number>) =>
      request<any>('/benefits?' + new URLSearchParams(params as any).toString()),
    get:     (id: number) => request<any>(`/benefits/${id}`),
    create:  (body: unknown) => request<any>('/benefits', { method: 'POST', body }),
    update:  (id: number, body: unknown) => request<any>(`/benefits/${id}`, { method: 'PATCH', body }),
    archive: (id: number) => request<any>(`/benefits/${id}`, { method: 'DELETE' }),
  },

  // ─── Waste ─────────────────────────────────────────────────────────────────
  waste: {
    list:    (params?: Record<string, string | number>) =>
      request<any>('/waste?' + new URLSearchParams(params as any).toString()),
    get:     (id: number) => request<any>(`/waste/${id}`),
    create:  (body: unknown) => request<any>('/waste', { method: 'POST', body }),
    update:  (id: number, body: unknown) => request<any>(`/waste/${id}`, { method: 'PATCH', body }),
    archive: (id: number) => request<any>(`/waste/${id}`, { method: 'DELETE' }),
  },

  // ─── Kaizen events ─────────────────────────────────────────────────────────
  kaizen: {
    list:       (params?: Record<string, string | number>) =>
      request<any>('/kaizen-events?' + new URLSearchParams(params as any).toString()),
    get:        (id: number) => request<any>(`/kaizen-events/${id}`),
    create:     (body: unknown) => request<any>('/kaizen-events', { method: 'POST', body }),
    update:     (id: number, body: unknown) => request<any>(`/kaizen-events/${id}`, { method: 'PATCH', body }),
    archive:    (id: number) => request<any>(`/kaizen-events/${id}`, { method: 'DELETE' }),
    linkItems:  (id: number, itemIds: number[]) =>
      request<any>(`/kaizen-events/${id}/items`, { method: 'POST', body: { itemIds } }),
    unlinkItem: (id: number, itemId: number) =>
      request<any>(`/kaizen-events/${id}/items/${itemId}`, { method: 'DELETE' }),
  },

  // ─── A3 ────────────────────────────────────────────────────────────────────
  a3: {
    list:    (params?: Record<string, string | number>) =>
      request<any>('/a3?' + new URLSearchParams(params as any).toString()),
    get:     (id: number) => request<any>(`/a3/${id}`),
    create:  (body: unknown) => request<any>('/a3', { method: 'POST', body }),
    update:  (id: number, body: unknown) => request<any>(`/a3/${id}`, { method: 'PATCH', body }),
    archive: (id: number) => request<any>(`/a3/${id}`, { method: 'DELETE' }),
  },

  // ─── KPIs ──────────────────────────────────────────────────────────────────
  kpis: {
    list:         (params?: Record<string, string | number>) =>
      request<any>('/kpis?' + new URLSearchParams(params as any).toString()),
    get:          (id: number) => request<any>(`/kpis/${id}`),
    create:       (body: unknown) => request<any>('/kpis', { method: 'POST', body }),
    update:       (id: number, body: unknown) => request<any>(`/kpis/${id}`, { method: 'PATCH', body }),
    archive:      (id: number) => request<any>(`/kpis/${id}`, { method: 'DELETE' }),
    listEntries:  (id: number, params?: Record<string, string | number>) =>
      request<any>(`/kpis/${id}/entries?` + new URLSearchParams(params as any).toString()),
    addEntry:     (id: number, body: unknown) => request<any>(`/kpis/${id}/entries`, { method: 'POST', body }),
  },

  // ─── 5S Audit ──────────────────────────────────────────────────────────────
  audit: {
    templates: {
      list:    (params?: Record<string, string | number>) =>
        request<any>('/audit-checklists/templates?' + new URLSearchParams(params as any).toString()),
      get:     (id: number) => request<any>(`/audit-checklists/templates/${id}`),
      create:  (body: unknown) => request<any>('/audit-checklists/templates', { method: 'POST', body }),
      archive: (id: number) => request<any>(`/audit-checklists/templates/${id}`, { method: 'DELETE' }),
    },
    runs: {
      list:    (params?: Record<string, string | number>) =>
        request<any>('/audit-checklists/runs?' + new URLSearchParams(params as any).toString()),
      get:     (id: number) => request<any>(`/audit-checklists/runs/${id}`),
      create:  (body: unknown) => request<any>('/audit-checklists/runs', { method: 'POST', body }),
      update:  (id: number, body: unknown) =>
        request<any>(`/audit-checklists/runs/${id}`, { method: 'PATCH', body }),
      score:   (id: number, body: unknown) =>
        request<any>(`/audit-checklists/runs/${id}/score`, { method: 'PATCH', body }),
      archive: (id: number) => request<any>(`/audit-checklists/runs/${id}`, { method: 'DELETE' }),
    },
  },

  // ─── VSM ───────────────────────────────────────────────────────────────────
  vsm: {
    list:       () => request<any>('/vsm'),
    get:        (id: number) => request<any>(`/vsm/${id}`),
    create:     (body: unknown) => request<any>('/vsm', { method: 'POST', body }),
    update:     (id: number, body: unknown) => request<any>(`/vsm/${id}`, { method: 'PATCH', body }),
    archive:    (id: number) => request<any>(`/vsm/${id}`, { method: 'DELETE' }),
    saveCanvas: (id: number, body: unknown) => request<any>(`/vsm/${id}/canvas`, { method: 'PUT', body }),
  },

  // ─── Dashboard ─────────────────────────────────────────────────────────────
  dashboard: {
    overview: () => request<any>('/dashboard/overview'),
    stats:    (days?: number) => request<any>(`/dashboard/stats${days ? `?days=${days}` : ''}`),
  },

  // ─── Areas (admin) ─────────────────────────────────────────────────────────
  areas: {
    list:    () => request<any>('/areas'),
    create:  (body: unknown) => request<any>('/areas', { method: 'POST', body }),
    update:  (id: number, body: unknown) => request<any>(`/areas/${id}`, { method: 'PATCH', body }),
    archive: (id: number) => request<any>(`/areas/${id}`, { method: 'DELETE' }),
  },

  // ─── Teams (admin) ─────────────────────────────────────────────────────────
  teams: {
    list:    () => request<any>('/teams'),
    create:  (body: unknown) => request<any>('/teams', { method: 'POST', body }),
    update:  (id: number, body: unknown) => request<any>(`/teams/${id}`, { method: 'PATCH', body }),
    archive: (id: number) => request<any>(`/teams/${id}`, { method: 'DELETE' }),
  },
}
