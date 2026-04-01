'use client'

import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { api } from './api'

export type AuthUser = {
  sub:         number
  email:       string
  tenantId:    number
  roleCode:    string
  firstName?:  string
  lastName?:   string
}

type AuthState =
  | { status: 'loading' }
  | { status: 'unauthenticated' }
  | { status: 'authenticated'; user: AuthUser }

type AuthContextValue = AuthState & {
  login:  (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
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

  const login = async (email: string, password: string) => {
    const res = await api.auth.login(email, password) as any
    // The API sets an httpOnly cookie; just re-fetch /me to confirm
    setState({ status: 'authenticated', user: res.data.user })
  }

  const logout = async () => {
    await api.auth.logout()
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
