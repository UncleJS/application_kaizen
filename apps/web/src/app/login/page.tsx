import { useState, useEffect, FormEvent } from 'react'
import { useAuth } from '@/lib/auth-context'
import { listAllPublicTenants } from '@/lib/api'
import { safeNext } from '@/lib/safe-next'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { SiteFooter } from '@/components/layout/site-footer'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useNavigate, useSearchParams } from 'react-router-dom'

export default function LoginPage() {
  const { login, status } = useAuth()
  const router = useNavigate()
  const [searchParams] = useSearchParams()
  const next = safeNext(searchParams.get('next'))

  const [tenants,  setTenants]  = useState<{ id: number; name: string; slug: string }[]>([])
  const [tenantId, setTenantId] = useState<number | null>(null)
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState<string | null>(null)
  const [pending,  setPending]  = useState(false)

  useEffect(() => {
    let cancelled = false
    listAllPublicTenants()
      .then(r => { if (!cancelled) setTenants(r.data as { id: number; name: string; slug: string }[]) })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load workspaces')
      })
    return () => { cancelled = true }
  }, [])

  // Redirect after render — never during render
  useEffect(() => {
    if (status === 'authenticated') {
      router(next, { replace: true })
    }
  }, [status, router, next])

  if (status === 'authenticated') return null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!tenantId) { setError('Please select a workspace.'); return }
    setError(null)
    setPending(true)
    try {
      await login(email, password, tenantId)
      router(next, { replace: true })
    } catch (err: unknown) {
      setError((err as Error).message ?? 'Login failed')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="flex justify-end p-3">
        <ThemeToggle />
      </header>
      <div className="flex-1 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-2">
            <span className="text-3xl font-bold tracking-tight text-foreground">改善</span>
            <span className="text-xl font-semibold text-foreground">Kaizen</span>
          </div>
          <p className="text-sm text-foreground">Continuous Improvement Platform</p>
        </div>

        <Card className="border-border/60">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Sign in</CardTitle>
            <CardDescription>Select your workspace and sign in</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="workspace">Workspace</Label>
                <Select
                  value={tenantId ? String(tenantId) : ''}
                  onValueChange={v => setTenantId(Number(v))}
                >
                  <SelectTrigger id="workspace">
                    <SelectValue placeholder="Select workspace…" />
                  </SelectTrigger>
                  <SelectContent>
                    {tenants.map(t => (
                      <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </div>

              {error && (
                <p className="text-sm text-destructive bg-destructive/10 rounded px-3 py-2">
                  {error}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={pending}>
                {pending ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-foreground mt-6">
          Access is by invitation only. Contact your administrator.
        </p>
      </div>
      </div>
      <SiteFooter />
    </div>
  )
}
