import { useEffect } from 'react'
import { useAuth } from '@/lib/auth-context'
import { hasRole } from '@/lib/utils'
import { Outlet, useNavigate } from 'react-router-dom'

export default function AdminLayout() {
  const auth = useAuth()
  const router = useNavigate()

  useEffect(() => {
    if (auth.status === 'authenticated' && !hasRole(auth.user.roleCode, 'admin')) {
      router('/dashboard', { replace: true })
    }
  }, [auth.status, auth, router])

  if (auth.status === 'loading') {
    return (
      <div className="flex items-center justify-center py-24 text-foreground text-sm">
        Loading…
      </div>
    )
  }

  if (auth.status === 'authenticated' && !hasRole(auth.user.roleCode, 'admin')) {
    return null
  }

  return <Outlet />
}
