import { Elysia, t } from 'elysia'
import { mkdir } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { authGuard } from '../middleware/auth'
import { ROLE } from '@kaizen/shared'

const MAX_BYTES = 5 * 1024 * 1024
const MAX_DECLARED = 6 * 1024 * 1024
const CONTENT_TYPES: Record<string, string> = {
  jpg:  'image/jpeg',
  png:  'image/png',
  webp: 'image/webp',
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
    await mkdir(dir, { recursive: true })
    await Bun.write(join(dir, name), bytes)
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
