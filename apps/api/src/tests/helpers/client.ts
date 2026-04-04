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

export async function apiPost<T = unknown>(
  path: string,
  payload: unknown,
  token?: string,
): Promise<{ status: number; body: ApiResponse<T> }> {
  await ensureHealthy()
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })
  const body = await parseApiBody<T>(res)
  return { status: res.status, body }
}

export async function apiPut<T = unknown>(
  path: string,
  payload: unknown,
  token?: string,
): Promise<{ status: number; body: ApiResponse<T> }> {
  await ensureHealthy()
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })
  const body = await parseApiBody<T>(res)
  return { status: res.status, body }
}

export async function apiPatch<T = unknown>(
  path: string,
  payload: unknown,
  token?: string,
): Promise<{ status: number; body: ApiResponse<T> }> {
  await ensureHealthy()
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })
  const body = await parseApiBody<T>(res)
  return { status: res.status, body }
}

export async function apiDelete<T = unknown>(
  path: string,
  token?: string,
): Promise<{ status: number; body: ApiResponse<T> }> {
  await ensureHealthy()
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  const body = await parseApiBody<T>(res)
  return { status: res.status, body }
}
