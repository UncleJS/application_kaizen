import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'
import { api, tokenStore, onSessionExpired, decodeJwtExp } from './api'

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

  // Proactive expiry: read the token's `exp` claim and schedule a transition
  // to `unauthenticated` shortly before it fires. Prevents the UI from acting
  // on a stale token and avoids relying on the 401 round-trip alone.
  const scheduleExpiry = useCallback(() => {
    clearExpiryTimer()
    const token = tokenStore.get()
    if (!token) return
    const exp = decodeJwtExp(token)
    if (!exp) return
    const msUntilExpiry = exp * 1000 - Date.now()
    if (msUntilExpiry <= 0) {
      tokenStore.clear()
      setState({ status: 'unauthenticated' })
      return
    }
    // Fire 5 seconds early so an in-flight request triggered by the timer
    // still has a valid token at the time the server checks it.
    const fireIn = Math.max(1_000, msUntilExpiry - 5_000)
    expiryTimer.current = setTimeout(() => {
      tokenStore.clear()
      setState({ status: 'unauthenticated' })
    }, fireIn)
  }, [clearExpiryTimer])

  const refetch = useCallback(async () => {
    try {
      const res = await api.auth.me()
      const d = (res as { data: AuthUser }).data
      setState({ status: 'authenticated', user: d })
      scheduleExpiry()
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
    const d = res.data as { token: string; user: AuthUser }
    // Store JWT so all subsequent api.ts requests attach it as Bearer
    tokenStore.set(d.token)
    setState({ status: 'authenticated', user: d.user })
    scheduleExpiry()
  }

  const logout = async () => {
    await api.auth.logout()
    tokenStore.clear()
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

