import { Button } from '@astryxdesign/core/Button'
import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { useAuth, type User } from './auth'
import { LoginPage } from './LoginPage'

function SignedInHome({ user }: { user: User }) {
  const { signOut } = useAuth()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [error, setError] = useState('')

  async function handleSignOut() {
    setIsSigningOut(true)
    setError('')
    try {
      await signOut()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Sign-out failed. Try again.')
    } finally {
      setIsSigningOut(false)
    }
  }

  return (
    <>
      <header className="app-header">
        <div className="wordmark"><span className="brand-mark" aria-hidden="true" />SquadUp</div>
        <Button
          label={isSigningOut ? 'Signing out' : 'Sign out'}
          variant="secondary"
          isLoading={isSigningOut}
          isDisabled={isSigningOut}
          onClick={() => void handleSignOut()}
        />
      </header>
      <main className="home-content">
        <h1>Welcome, {user.username}</h1>
        {error && <p className="form-error" role="alert">{error}</p>}
      </main>
    </>
  )
}

export default function App() {
  const { user, isLoading, error, retry } = useAuth()

  if (isLoading) {
    return <main className="session-status" role="status">Checking your session…</main>
  }

  if (error) {
    return (
      <main className="session-status">
        <h1>Could not check your session</h1>
        <p role="alert">{error.message}</p>
        <Button label="Try again" onClick={retry} />
      </main>
    )
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/" element={user ? <SignedInHome user={user} /> : <Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
    </Routes>
  )
}
