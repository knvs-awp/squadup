import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { api, ApiError } from './api'
import { AuthContext, type Credentials, type User } from './auth'

const sessionKey = ['session']

async function currentUser(signal: AbortSignal) {
  try {
    const { user } = await api<{ user: User }>('/auth/me', { signal })
    return user
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => currentUser(signal),
    retry: false,
  })

  async function setUser(user: User | null) {
    await queryClient.cancelQueries({ queryKey: sessionKey })
    queryClient.setQueryData(sessionKey, user)
  }

  async function signIn(credentials: Credentials) {
    const { user } = await api<{ user: User }>('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    })
    await setUser(user)
  }

  async function signOut() {
    await api<void>('/auth/logout', { method: 'POST' })
    await setUser(null)
  }

  return (
    <AuthContext.Provider value={{
      user: session.data ?? null,
      isLoading: session.isPending,
      error: session.data === undefined ? session.error : null,
      retry: () => { void session.refetch() },
      signIn,
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  )
}
