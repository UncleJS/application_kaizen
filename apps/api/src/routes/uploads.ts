import { Elysia, t } from 'elysia'
import { mkdir, readdir, stat } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { authGuard, requireRole } from '../middleware/auth'
import { ERROR_CODE, ROLE } from '@kaizen/shared'

const MAX_BYTES = 5 * 1024 * 1024
const MAX_DECLARED = 6 * 1024 * 1024
const CONTENT_TYPES: Record<string, string> = {
  jpg:  'image/jpeg',
  png:  'image/png',
  webp: 'image/webp',
}

/** Per-tenant storage cap, UPLOAD_TENANT_QUOTA_MB (default 500 MB). */
function tenantQuotaBytes(): number {
  const mb = Number(process.env.UPLOAD_TENANT_QUOTA_MB ?? 500)
  return (Number.isFinite(mb) && mb > 0 ? mb : 500) * 1024 * 1024
}

/** Bytes already stored for one tenant (flat directory of photos). */
async function tenantUsage(dir: string): Promise<number> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return 0
  }
  let total = 0
  for (const name of names) {
    try {
      const info = await stat(join(dir, name))
      if (info.isFile()) total += info.size
    } catch {
      // File removed between readdir and stat: not counted.
    }
  }
  return total
}

// Per-tenant mutex around the quota check and the write. Without it, two
// concurrent uploads both see the old usage and together overshoot the quota.
// ASSUMPTION: a single API process writes the uploads volume (one kaizen-api
// container, one Bun process). With several processes or replicas this lock
// no longer covers all writers and would need a shared lock (e.g. a DB row
// lock or a lock file on the volume).
const tenantLocks = new Map<number, Promise<void>>()

async function withTenantLock<T>(tenantId: number, fn: () => Promise<T>): Promise<T> {
  const previous = tenantLocks.get(tenantId) ?? Promise.resolve()
  let release!: () => void
  const current = new Promise<void>((r) => { release = r })
  const tail = previous.then(() => current)
  tenantLocks.set(tenantId, tail)
  await previous
  try {
    return await fn()
  } finally {
    release()
    // Drop the entry once nobody is queued behind this holder.
    if (tenantLocks.get(tenantId) === tail) tenantLocks.delete(tenantId)
  }
}

function uploadRoot(): string {
  return resolve(process.env.UPLOAD_DIR ?? '/tmp/kaizen-uploads')
}

function safeFile(tenantId: number, name: string): string | null {
  if (!/^[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(name)) return null
  const full = resolve(uploadRoot(), String(tenantId), name)
  const root = resolve(uploadRoot(), String(tenantId))
  if (full !== root && !full.startsWith(root + sep)) return null
  return full
}

function sniffImage(buf: Uint8Array): 'jpg' | 'png' | 'webp' | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg'
  if (
    buf.length >= 8
    && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
    && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) return 'png'
  if (
    buf.length >= 12
    && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46
    && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) return 'webp'
  return null
}

export const uploadRoutes = new Elysia({ prefix: '/uploads' })
  .use(authGuard)

  .post('/audit-photo', async ({ user, request, set }) => {
    // Viewers are read-only: uploading needs CONTRIBUTOR or higher.
    requireRole(user, ROLE.CONTRIBUTOR)
    const declared = Number(request.headers.get('content-length') ?? '')
    if (Number.isFinite(declared) && declared > MAX_DECLARED) {
      set.status = 413
      return { success: false, error: { code: 'PAYLOAD_TOO_LARGE', message: 'Photo must be 5 MB or smaller' } }
    }
    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      set.status = 400
      return { success: false, error: { code: 'VALIDATION_ERROR', message: 'Expected a file field' } }
    }
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (bytes.byteLength > MAX_BYTES) {
      set.status = 422
      return { success: false, error: { code: 'VALIDATION_ERROR', message: 'Photo must be 5 MB or smaller' } }
    }
    const ext = sniffImage(bytes)
    if (!ext) {
      set.status = 422
      return { success: false, error: { code: 'VALIDATION_ERROR', message: 'Photo must be JPEG, PNG, or WebP' } }
    }
    const name = `${crypto.randomUUID()}.${ext}`
    const dir = join(uploadRoot(), String(user.tenantId))
    const stored = await withTenantLock(user.tenantId, async () => {
      if ((await tenantUsage(dir)) + bytes.byteLength > tenantQuotaBytes()) return false
      await mkdir(dir, { recursive: true })
      await Bun.write(join(dir, name), bytes)
      return true
    })
    if (!stored) {
      set.status = 413
      return {
        success: false,
        error: { code: ERROR_CODE.QUOTA_EXCEEDED, message: 'This tenant has used its photo storage quota' },
      }
    }
    return { success: true, data: { photoUrl: `/uploads/${user.tenantId}/${name}` } }
  }, { detail: { tags: ['audit'], summary: 'Upload a 5S audit photo for the current tenant' } })

  .get('/:tenantId/:name', async ({ user, params, set }) => {
    const tenantId = Number(params.tenantId)
    if (user.roleCode !== ROLE.SUPER_ADMIN && tenantId !== user.tenantId) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: 'Photo belongs to another tenant' } }
    }
    const path = safeFile(tenantId, params.name)
    if (!path) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Photo not found' } }
    }
    const file = Bun.file(path)
    if (!(await file.exists())) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Photo not found' } }
    }
    const ext = params.name.split('.').pop()?.toLowerCase() ?? ''
    const contentType = CONTENT_TYPES[ext] ?? 'application/octet-stream'
    return new Response(file, {
      headers: {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': 'inline',
      },
    })
  }, {
    params: t.Object({ tenantId: t.Numeric(), name: t.String() }),
    detail: { tags: ['audit'], summary: 'Fetch a tenant-scoped audit photo' },
  })
