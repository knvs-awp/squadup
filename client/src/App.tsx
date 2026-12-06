import { Button } from '@astryxdesign/core/Button'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router'
import { useAuth, type User } from './auth'
import { LoginPage } from './LoginPage'
import { AdminSquadsPage } from './squads/AdminSquadsPage'
import { BrowsePage, MySquadsPage } from './squads/BrowsePage'
import { EditSquadPage, SquadForm } from './squads/SquadForm'
import { SquadPage } from './squads/SquadPage'
import './squads/screens.css'

function SignedInLayout({ user }: { user: User }) {
  const { signOut } = useAuth()
  const { pathname, state } = useLocation()
  const main = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [error, setError] = useState('')
  const notice = typeof state?.notice === 'string' ? state.notice : ''

  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname])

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
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="app-header">
        <Link to="/" className="wordmark"><span className="brand-mark" aria-hidden="true" />SquadUp</Link>
        <nav className="app-nav" aria-label="Main navigation">
          <NavLink to="/" end>Browse squads</NavLink>
          <NavLink to="/my-squads">My squads</NavLink>
          {user.role === 'admin' && <NavLink to="/admin/squads">All squads</NavLink>}
        </nav>
        <div className="account">
          <span>{user.username}</span>
          <Button
            label={isSigningOut ? 'Signing out' : 'Sign out'}
            variant="secondary"
            isLoading={isSigningOut}
            isDisabled={isSigningOut}
            onClick={() => void handleSignOut()}
          />
        </div>
      </header>
      <main id="main-content" className="home-content" tabIndex={-1} ref={main}>
        {error && <p className="form-error" role="alert">{error}</p>}
        <p className="action-notice" role="status">{notice}</p>
        <Outlet />
      </main>
    </>
  )
}

export default function App() {
  const { user, isLoading, error, retry } = useAuth()

  if (isLoading) {
    return <main className="session-status"><p role="status">Checking your session...</p></main>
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
      <Route element={user ? <SignedInLayout user={user} /> : <Navigate to="/login" replace />}>
        <Route index element={<BrowsePage />} />
        <Route path="/my-squads" element={<MySquadsPage />} />
        <Route path="/admin/squads" element={user?.role === 'admin' ? <AdminSquadsPage /> : <Navigate to="/" replace />} />
        <Route path="/squads/new" element={<SquadForm />} />
        <Route path="/squads/:id" element={<SquadPage />} />
        <Route path="/squads/:id/edit" element={<EditSquadPage />} />
      </Route>
      <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
    </Routes>
  )
}
