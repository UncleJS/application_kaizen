'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import { hasRole } from '@/lib/utils'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const auth = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (auth.status === 'authenticated' && !hasRole(auth.user.roleCode, 'admin')) {
      router.replace('/dashboard')
    }
  }, [auth.status, auth, router])

  if (auth.status === 'loading') {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground text-sm">
        Loading…
      </div>
    )
  }

  if (auth.status === 'authenticated' && !hasRole(auth.user.roleCode, 'admin')) {
    return null
  }

  return <>{children}</>
}
