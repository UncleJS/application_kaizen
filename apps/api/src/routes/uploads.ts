import { Elysia, t } from 'elysia'
import { mkdir } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { authGuard } from '../middleware/auth'
import { ROLE } from '@kaizen/shared'

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png':  'png',
  'image/webp': 'webp',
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

export const uploadRoutes = new Elysia({ prefix: '/uploads' })
  .use(authGuard)

  .post('/audit-photo', async ({ user, request, set }) => {
    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      set.status = 400
      return { success: false, error: { code: 'VALIDATION_ERROR', message: 'Expected a file field' } }
    }
    const ext = ALLOWED[file.type]
    if (!ext) {
      set.status = 422
      return { success: false, error: { code: 'VALIDATION_ERROR', message: 'Photo must be JPEG, PNG, or WebP' } }
    }
    if (file.size > MAX_BYTES) {
      set.status = 422
      return { success: false, error: { code: 'VALIDATION_ERROR', message: 'Photo must be 5 MB or smaller' } }
    }
    const name = `${crypto.randomUUID()}.${ext}`
    const dir = join(uploadRoot(), String(user.tenantId))
    await mkdir(dir, { recursive: true })
    await Bun.write(join(dir, name), await file.arrayBuffer())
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
    return new Response(file)
  }, {
    params: t.Object({ tenantId: t.Numeric(), name: t.String() }),
    detail: { tags: ['audit'], summary: 'Fetch a tenant-scoped audit photo' },
  })
