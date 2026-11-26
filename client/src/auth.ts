import { createContext, useContext } from 'react'

export type User = { id: number; username: string; role: 'player' | 'admin' }
export type Credentials = { username: string; password: string }

type AuthContextValue = {
  user: User | null
  isLoading: boolean
  error: Error | null
  retry: () => void
  signIn: (credentials: Credentials) => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth requires AuthProvider')
  return auth
}
