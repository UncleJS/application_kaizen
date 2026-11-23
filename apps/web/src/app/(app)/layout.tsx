import { useEffect } from 'react'
import { useAuth } from '@/lib/auth-context'
import { Sidebar, useSidebarCollapsed } from '@/components/layout/sidebar'
import { ReloginDialog } from '@/components/layout/relogin-dialog'
import { SiteFooter } from '@/components/layout/site-footer'
import { loginPathFor } from '@/lib/safe-next'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'

export default function AppLayout() {
  const auth = useAuth()
  const { status } = auth
  const router = useNavigate()
  const location = useLocation()
  const { collapsed, toggle } = useSidebarCollapsed()
  const loggedOut = status === 'unauthenticated' && auth.reason === 'logout'

  useEffect(() => {
    if (status === 'unauthenticated') {
      // After an explicit sign-out go to plain /login; otherwise come back
      // to this page after signing in.
      router(
        loggedOut ? '/login' : loginPathFor(location.pathname, location.search, location.hash),
        { replace: true },
      )
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, loggedOut, router])

  if (status === 'loading' || status === 'unauthenticated') {
    return (
      <div className="min-h-screen flex items-center justify-center text-foreground text-sm">
        Loading…
      </div>
    )
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div className="flex-1 flex flex-col min-w-0 bg-background">
        <main className="flex-1 overflow-y-auto p-6 min-w-0">
          <Outlet />
        </main>
        <SiteFooter />
      </div>
      <ReloginDialog />
    </div>
  )
}
