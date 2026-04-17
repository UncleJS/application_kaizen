import { useState, useEffect, FormEvent } from 'react'
import { useAuth } from '@/lib/auth-context'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useNavigate } from 'react-router-dom'

export default function LoginPage() {
  const { login, status } = useAuth()
  const router = useNavigate()

  const [slug,     setSlug]     = useState('')
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState<string | null>(null)
  const [pending,  setPending]  = useState(false)

  // Redirect after render — never during render
  useEffect(() => {
    if (status === 'authenticated') {
      router('/dashboard', { replace: true })
    }
  }, [status, router])

  if (status === 'authenticated') return null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setPending(true)
    try {
      const slugRes = await api.tenants.bySlug(slug.trim().toLowerCase())
      const tenantId = slugRes.data.id
      await login(email, password, tenantId)
      router('/dashboard', { replace: true })
    } catch (err: unknown) {
      if ((err as Error).message?.toLowerCase().includes('not found') || (err as Error).message?.includes('NOT_FOUND')) {
        setError('Workspace not found. Check the slug and try again.')
      } else {
        setError((err as Error).message ?? 'Login failed')
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-2">
            <span className="text-3xl font-bold tracking-tight text-white">改善</span>
            <span className="text-xl font-semibold text-foreground">Kaizen</span>
          </div>
          <p className="text-sm text-foreground">Continuous Improvement Platform</p>
        </div>

        <Card className="border-border/60">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Sign in</CardTitle>
            <CardDescription>Enter your workspace slug and credentials</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="slug">Workspace</Label>
                <Input
                  id="slug"
                  type="text"
                  autoComplete="organization"
                  placeholder="your-workspace"
                  required
                  value={slug}
                  onChange={e => setSlug(e.target.value)}
                />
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
  )
}
