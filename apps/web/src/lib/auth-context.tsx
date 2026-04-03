'use client'

import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { api, tokenStore } from './api'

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

  const refetch = useCallback(async () => {
    try {
      const res = await api.auth.me() as any
      setState({ status: 'authenticated', user: res.data })
    } catch {
      setState({ status: 'unauthenticated' })
    }
  }, [])

  useEffect(() => { refetch() }, [refetch])

  const login = async (email: string, password: string, tenantId: number) => {
    const res = await api.auth.login(email, password, tenantId) as any
    // Store JWT so all subsequent api.ts requests attach it as Bearer
    tokenStore.set(res.data.token)
    setState({ status: 'authenticated', user: res.data.user })
  }

  const logout = async () => {
    await api.auth.logout()
    tokenStore.clear()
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

