import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'
import { api, onSessionExpired } from './api'

export type AuthUser = {
  sub:          number
  email:        string
  tenantId:     number
  tenantName:   string
  roleCode:     string
  firstName:    string
  lastName:     string
  isSuperAdmin: boolean
}

type AuthState =
  | { status: 'loading' }
  | { status: 'unauthenticated' }
  | { status: 'authenticated'; user: AuthUser }

type AuthContextValue = AuthState & {
  login:   (email: string, password: string, tenantId: number) => Promise<void>
  logout:  () => Promise<void>
  refetch: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const expiryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearExpiryTimer = useCallback(() => {
    if (expiryTimer.current) {
      clearTimeout(expiryTimer.current)
      expiryTimer.current = null
    }
  }, [])

  // Proactive expiry from the server-provided exp (unix seconds). The JWT
  // itself stays in an httpOnly cookie and is not readable here.
  const scheduleExpiry = useCallback((exp?: number) => {
    clearExpiryTimer()
    if (!exp) return
    const msUntilExpiry = exp * 1000 - Date.now()
    if (msUntilExpiry <= 0) {
      setState({ status: 'unauthenticated' })
      return
    }
    const fireIn = Math.max(1_000, msUntilExpiry - 5_000)
    expiryTimer.current = setTimeout(() => {
      setState({ status: 'unauthenticated' })
    }, fireIn)
  }, [clearExpiryTimer])

  const refetch = useCallback(async () => {
    try {
      const res = await api.auth.me()
      const d = (res as { data: AuthUser & { exp?: number } }).data
      setState({ status: 'authenticated', user: d })
      scheduleExpiry(d.exp)
    } catch {
      clearExpiryTimer()
      setState({ status: 'unauthenticated' })
    }
  }, [scheduleExpiry, clearExpiryTimer])

  useEffect(() => {
    // Register the session-expired callback so a 401 from api.ts triggers
    // an in-app transition instead of a hard window.location redirect.
    onSessionExpired(() => {
      clearExpiryTimer()
      setState({ status: 'unauthenticated' })
    })
    return () => {
      onSessionExpired(null)
      clearExpiryTimer()
    }
  }, [clearExpiryTimer])

  useEffect(() => { refetch() }, [refetch])

  const login = async (email: string, password: string, tenantId: number) => {
    const res = await api.auth.login(email, password, tenantId)
    const d = res.data as { user: AuthUser; expiresIn: number }
    setState({ status: 'authenticated', user: d.user })
    scheduleExpiry(Math.floor(Date.now() / 1000) + d.expiresIn)
  }

  const logout = async () => {
    try {
      await api.auth.logout()
    } catch {
      // Cookie may already be gone; still leave the signed-in shell.
    }
    clearExpiryTimer()
    setState({ status: 'unauthenticated' })
  }

  return (
    <AuthContext.Provider value={{ ...state, login, logout, refetch }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

export function useRequireAuth(): AuthUser {
  const auth = useAuth()
  if (auth.status !== 'authenticated') throw new Error('Not authenticated')
  return auth.user
}

// ─── ROLE_RANK + hasRole (frontend mirror of backend requireRole) ─────────────
export const ROLE_RANK: Record<string, number> = {
  super_admin: 50,
  admin:       40,
  manager:     30,
  contributor: 20,
  viewer:      10,
}

/** Returns true if user's role meets or exceeds minRole */
export function hasRole(userRoleCode: string, minRole: string): boolean {
  return (ROLE_RANK[userRoleCode] ?? 0) >= (ROLE_RANK[minRole] ?? 0)
}

