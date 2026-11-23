import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '@/lib/auth-context'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'

/**
 * Shown over the current page when the session expires (401 or token
 * timeout). The page underneath stays mounted, so unsaved form input is
 * kept; signing in again reloads queries that failed and lets the user
 * retry the save. It cannot be dismissed — the only ways out are signing
 * in again or signing in as someone else (which leaves the page).
 */
export function ReloginDialog() {
  const auth = useAuth()
  const open = auth.status === 'authenticated' && auth.sessionExpired === true
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState<string | null>(null)
  const [pending,  setPending]  = useState(false)

  useEffect(() => {
    if (!open) { setPassword(''); setError(null) }
  }, [open])

  if (auth.status !== 'authenticated') return null
  const { user } = auth

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setPending(true)
    try {
      await auth.relogin(password)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={() => { /* not dismissible */ }}>
      <DialogContent
        className="max-w-sm [&>button.absolute]:hidden"
        onEscapeKeyDown={e => e.preventDefault()}
        onPointerDownOutside={e => e.preventDefault()}
        onInteractOutside={e => e.preventDefault()}
        data-testid="relogin-dialog"
      >
        <DialogHeader>
          <DialogTitle>Session expired</DialogTitle>
          <DialogDescription>
            Sign in again to continue. Your unsaved changes on this page are kept.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="relogin-email">Email</Label>
            <Input id="relogin-email" type="email" value={user.email} readOnly disabled autoComplete="username" />
            <p className="text-xs text-muted-foreground">Workspace: {user.tenantName}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="relogin-password">Password</Label>
            <Input
              id="relogin-password"
              type="password"
              autoComplete="current-password"
              autoFocus
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive bg-destructive/10 rounded px-3 py-2">{error}</p>
          )}
          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => { void auth.logout({ keepReturnPath: true }) }}
            >
              Sign in as someone else
            </Button>
            <Button type="submit" disabled={pending || password === ''}>
              {pending ? 'Signing in…' : 'Sign in'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
