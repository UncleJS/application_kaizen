import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'
import { api, notifySessionRestored, onSessionExpired } from './api'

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
  // `reason: 'logout'` = the user signed out on purpose (no ?next= return path).
  | { status: 'unauthenticated'; reason?: 'logout' }
  // `sessionExpired`: the server rejected the session (401) or the token ran
  // out. The page stays mounted and a re-login dialog is shown over it.
  | { status: 'authenticated'; user: AuthUser; sessionExpired?: boolean }

type AuthContextValue = AuthState & {
  login:   (email: string, password: string, tenantId: number) => Promise<void>
  /** Sign in again after the session expired, keeping the current page. */
  relogin: (password: string) => Promise<void>
  /** `keepReturnPath`: go to /login?next=<current page> instead of plain /login. */
  logout:  (opts?: { keepReturnPath?: boolean }) => Promise<void>
  refetch: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const expiryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Keep the signed-in shell (and the page's unsaved input) mounted; the
  // app layout shows a re-login dialog. Before the first /auth/me answer
  // there is no page to keep, so go straight to unauthenticated.
  const markExpired = useCallback(() => {
    setState(prev => (
      prev.status === 'authenticated'
        ? { ...prev, sessionExpired: true }
        : { status: 'unauthenticated' }
    ))
  }, [])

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
      markExpired()
      return
    }
    const fireIn = Math.max(1_000, msUntilExpiry - 5_000)
    expiryTimer.current = setTimeout(markExpired, fireIn)
  }, [clearExpiryTimer, markExpired])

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
      markExpired()
    })
    return () => {
      onSessionExpired(null)
      clearExpiryTimer()
    }
  }, [clearExpiryTimer, markExpired])

  useEffect(() => { refetch() }, [refetch])

  const login = async (email: string, password: string, tenantId: number) => {
    const res = await api.auth.login(email, password, tenantId)
    const d = res.data as { user: AuthUser; expiresIn: number }
    setState({ status: 'authenticated', user: d.user })
    scheduleExpiry(Math.floor(Date.now() / 1000) + d.expiresIn)
  }

  const relogin = async (password: string) => {
    if (state.status !== 'authenticated') throw new Error('Not signed in')
    const { email, tenantId } = state.user
    const res = await api.auth.login(email, password, tenantId)
    const d = res.data as { user: AuthUser; expiresIn: number }
    setState({ status: 'authenticated', user: d.user })
    scheduleExpiry(Math.floor(Date.now() / 1000) + d.expiresIn)
    // Queries that failed with 401 while the dialog was open reload now.
    notifySessionRestored()
  }

  const logout = async (opts?: { keepReturnPath?: boolean }) => {
    try {
      await api.auth.logout()
    } catch {
      // Cookie may already be gone; still leave the signed-in shell.
    }
    clearExpiryTimer()
    setState(opts?.keepReturnPath ? { status: 'unauthenticated' } : { status: 'unauthenticated', reason: 'logout' })
  }

  return (
    <AuthContext.Provider value={{ ...state, login, relogin, logout, refetch }}>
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

