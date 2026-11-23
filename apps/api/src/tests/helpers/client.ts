/**
 * Typed fetch wrapper for API integration tests.
 * Base URL: http://localhost:14851 (kaizen-dev pod / API_URL env)
 *
 * On the very first call it performs a GET /health to verify the API is
 * reachable. If the API is not up, the test run exits immediately with a
 * clear message rather than failing each test with a connection error.
 */

const BASE_URL = process.env.API_URL ?? 'http://localhost:14851'
let _healthChecked = false

async function ensureHealthy(): Promise<void> {
  if (_healthChecked) return
  try {
    const res = await fetch(`${BASE_URL}/health`, { signal: AbortSignal.timeout(5_000) })
    if (!res.ok) throw new Error(`/health returned ${res.status}`)
    _healthChecked = true
  } catch (err) {
    console.error('\n❌ API health check failed — is the kaizen-dev container running?\n')
    console.error(`   Expected: ${BASE_URL}/health`)
    console.error(`   Error:    ${(err as Error).message}\n`)
    process.exit(1)
  }
}

export type ApiResponse<T = unknown> = {
  success: boolean
  data?: T
  error?: { code: string; message: string }
  pagination?: { page: number; pageSize: number; total: number; totalPages: number }
}

async function parseApiBody<T>(res: Response): Promise<ApiResponse<T>> {
  try {
    return (await res.json()) as ApiResponse<T>
  } catch {
    const text = await res.text().catch(() => '')
    return {
      success: false,
      error: {
        code: 'NON_JSON_RESPONSE',
        message: text || `HTTP ${res.status}`,
      },
    }
  }
}

export async function apiGet<T = unknown>(
  path: string,
  token?: string,
): Promise<{ status: number; body: ApiResponse<T> }> {
  await ensureHealthy()
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  const body = await parseApiBody<T>(res)
  return { status: res.status, body }
}

/** Every state-changing request must carry this header (CSRF guard). */
export const CSRF_HEADERS = { 'X-Requested-With': 'kaizen' } as const

export async function apiRequest<T = unknown>(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  payload?: unknown,
  token?: string,
  opts: { csrf?: boolean; headers?: Record<string, string> } = {},
): Promise<{ status: number; body: ApiResponse<T> }> {
  await ensureHealthy()
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(payload !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.csrf === false ? {} : CSRF_HEADERS),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers ?? {}),
    },
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
  })
  const body = await parseApiBody<T>(res)
  return { status: res.status, body }
}

export function apiPost<T = unknown>(path: string, payload: unknown, token?: string) {
  return apiRequest<T>('POST', path, payload, token)
}

export function apiPut<T = unknown>(path: string, payload: unknown, token?: string) {
  return apiRequest<T>('PUT', path, payload, token)
}

export function apiPatch<T = unknown>(path: string, payload: unknown, token?: string) {
  return apiRequest<T>('PATCH', path, payload, token)
}

export function apiDelete<T = unknown>(path: string, token?: string) {
  return apiRequest<T>('DELETE', path, undefined, token)
}

/**
 * Headers that make the API treat `ip` as the client address, as Caddy does:
 * the proxy secret (KAIZEN_PROXY_SECRET, from dev.env) plus X-Forwarded-For.
 */
export function asProxiedClient(ip: string, secret = process.env.KAIZEN_PROXY_SECRET ?? ''): Record<string, string> {
  return { 'X-Kaizen-Proxy': secret, 'X-Forwarded-For': ip }
}

/** The current updatedAt of the record at `getPath` (for expectedUpdatedAt). */
export async function currentVersion(getPath: string, token?: string): Promise<string> {
  const { status, body } = await apiGet<{ updatedAt?: string }>(getPath, token)
  const updatedAt = body.data?.updatedAt
  if (status !== 200 || typeof updatedAt !== 'string') {
    throw new Error(`Cannot read updatedAt from ${getPath} (status=${status})`)
  }
  return updatedAt
}

/** PATCH with expectedUpdatedAt read from the record first (GET `getPath`, default `path`). */
export async function apiPatchVersioned<T = unknown>(
  path: string,
  payload: Record<string, unknown>,
  token?: string,
  getPath = path,
) {
  const expectedUpdatedAt = await currentVersion(getPath, token)
  return apiPatch<T>(path, { ...payload, expectedUpdatedAt }, token)
}

/** PUT with expectedUpdatedAt read from the record at `getPath` first. */
export async function apiPutVersioned<T = unknown>(
  path: string,
  payload: Record<string, unknown>,
  token: string | undefined,
  getPath: string,
) {
  const expectedUpdatedAt = await currentVersion(getPath, token)
  return apiPut<T>(path, { ...payload, expectedUpdatedAt }, token)
}
