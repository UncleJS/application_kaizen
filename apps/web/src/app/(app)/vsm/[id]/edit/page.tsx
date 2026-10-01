import { useState, useEffect, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, type ApiList, unwrapRecord} from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { Label }    from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft } from 'lucide-react'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/lib/auth-context'
import { hasRole } from '@/lib/utils'
import { ArchiveButton } from '@/components/shared/archive-button'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-foreground">{label}</Label>
      {children}
    </div>
  )
}

export default function EditVsmPage() {
  const id = useParams().id
  const router  = useNavigate()
  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canArchive = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data } = useQuery(() => api.vsm.get(Number(id)), [id])

  const { data: stateData } = useQuery(() => api.lookups.vsmMapStates(), [])
  const { data: areaData }  = useQuery(() => api.lookups.areas(),        [])
  const { data: userData }  = useQuery(() => api.lookups.users(),        [])

  const states = unwrapList(stateData)
  const areas  = unwrapList(areaData )
  const users  = unwrapList(userData )

  const { mutate, pending, error } = useMutation(
    (body: unknown) => api.vsm.update(Number(id), body),
  )

  const [form, setForm] = useState({
    name:        '',
    description: '',
    stateId:     '',
    assignedTo:  '',
    areaId:      '',
  })

  useEffect(() => {
    const map = unwrapRecord(data)
    if (!map) return
    setForm({
      name:  String(map.name ?? ''),
      description:  String(map.description ?? ''),
      stateId:     String(map.stateId    ?? ''),
      assignedTo:  String(map.assignedTo ?? ''),
      areaId:      String(map.areaId     ?? ''),
    })
  }, [data])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = {}
    if (form.name)        body.name        = form.name
    if (form.description) body.description = form.description
    if (form.stateId)     body.stateId     = Number(form.stateId)
    if (form.assignedTo)  body.assignedTo  = Number(form.assignedTo)
    if (form.areaId)      body.areaId      = Number(form.areaId)

    const result = await mutate(body) as ApiList
    if (result) {
      router('/vsm')
    }
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load value stream map.</div>
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">Edit Value Stream Map</h1>
        {canArchive && (
          <ArchiveButton noun="value stream map" archive={() => api.vsm.archive(Number(id))} onDone={() => router('/vsm')} />
        )}
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Map details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="Name *">
              <Input
                required
                minLength={3}
                value={form.name}
                onChange={e => set('name', e.target.value)}
              />
            </Field>

            <Field label="Description">
              <Textarea
                rows={2}
                value={form.description}
                onChange={e => set('description', e.target.value)}
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Map State">
                <Select value={form.stateId} onValueChange={v => set('stateId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {states.map((s: Record<string, unknown>) => (
                      <SelectItem key={String(s.id ?? "")} value={String(s.id)}>{String(s.label ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Assigned To">
                <Select value={form.assignedTo} onValueChange={v => set('assignedTo', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {users.map((u: Record<string, unknown>) => (
                      <SelectItem key={String(u.id ?? "")} value={String(u.id)}>{String(u.firstName ?? "")} {String(u.lastName ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Area">
                <Select value={form.areaId} onValueChange={v => set('areaId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {areas.map((a: Record<string, unknown>) => (
                      <SelectItem key={String(a.id ?? "")} value={String(a.id)}>{String(a.name ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending || !form.name}>
                {pending ? 'Saving…' : 'Save changes'}
              </Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
