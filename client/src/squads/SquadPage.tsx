import { Button } from '@astryxdesign/core/Button'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { Link, useNavigate, useParams, type LinkProps } from 'react-router'
import { api } from '../api'
import { useAuth } from '../auth'
import { formatSchedule, squadState, squadUnavailable, useSquad } from './data'
import { GameCover, QueryFeedback } from './Shared'

function ButtonLink({ href, ...props }: Omit<LinkProps, 'to'> & { href: string }) {
  return <Link to={href} {...props} />
}

export function SquadPage() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const query = useSquad(id)
  const queryClient = useQueryClient()
  const heading = useRef<HTMLHeadingElement>(null)
  const squadPath = `/squads/${encodeURIComponent(id)}`
  const listPath = user?.role === 'admin' ? '/admin/squads' : '/'
  const listLabel = user?.role === 'admin' ? 'All squads' : 'Browse squads'
  const change = useMutation({
    mutationKey: ['squad-action', id],
    mutationFn: ({ path, method }: { path: string, method: 'POST' | 'DELETE' }) => api(path, { method }),
    onSuccess: (_result, { path }) => {
      if (path === squadPath) {
        queryClient.removeQueries({
          queryKey: ['squads'],
          predicate: ({ queryKey }) => queryKey[2] === 'detail' && queryKey[3] === id,
        })
        return queryClient.invalidateQueries({ queryKey: ['squads'] })
      }
      return queryClient.invalidateQueries({ queryKey: ['squads', user?.id] })
    },
  })

  function act(path: string, notice: string, method: 'POST' | 'DELETE' = 'POST') {
    const focused = document.activeElement
    change.mutate({ path, method }, {
      onSuccess: () => {
        const active = document.activeElement
        if (path !== squadPath && (active === focused || active === document.body)) heading.current?.focus()
        void navigate(path === squadPath ? listPath : squadPath, { replace: true, state: { notice } })
      },
    })
  }

  function removeSquad() {
    if (window.confirm('Permanently remove this squad?')) {
      act(squadPath, 'Squad removed.', 'DELETE')
    }
  }

  const unavailable = squadUnavailable(query.error)
  if (!query.data || unavailable) {
    return <div className="detail-page">
      <Link className="back-link" to={listPath}>{listLabel}</Link>
      <h1>Squad details</h1>
      <QueryFeedback query={query} loading="Loading squad…" failure="Could not load squad." canRetry={!unavailable} />
    </div>
  }

  const { squad } = query.data
  const isHost = user!.id === squad.hostId
  const joined = squad.playerIds.includes(user!.id)
  const state = squadState(squad)
  const busy = change.isPending

  return (
    <div className="detail-page">
      <Link className="back-link" to={listPath}>{listLabel}</Link>
      <QueryFeedback query={query} loading="Loading squad…" failure="Could not refresh squad details." />
      <div className="detail-layout">
        <section className="surface detail-summary">
          <GameCover key={squad.game.id} game={squad.game} className="detail-cover" />
          <div className="detail-body">
            <div className="card-meta"><span>{squad.game.title}</span><span className="pill">{state}</span></div>
            <h1 ref={heading} tabIndex={-1}>{squad.title}</h1>
            <p>{squad.game.genre} · {squad.game.platform}</p>
            <dl className="schedule">
              <div><dt>Starts</dt><dd><time dateTime={squad.startsAt}>{formatSchedule(squad.startsAt)}</time></dd></div>
              <div><dt>Ends</dt><dd><time dateTime={squad.endsAt}>{formatSchedule(squad.endsAt)}</time></dd></div>
            </dl>
            <div className="squad-actions">
              {isHost && (state === 'Open' || state === 'Full') && (
                <Button label="Edit squad" variant="primary" width="7.5rem" href={`${squadPath}/edit`} as={ButtonLink} />
              )}
              {isHost && squad.status === 'active' && (
                <Button label="Cancel squad" variant="destructive" width="7.5rem" isDisabled={busy}
                  onClick={() => { if (window.confirm('Cancel this squad?')) act(`${squadPath}/cancel`, 'Squad cancelled.') }} />
              )}
              {!isHost && joined && <Button label="Leave squad" variant="secondary" isDisabled={busy}
                onClick={() => act(`${squadPath}/leave`, 'You left the squad.')} />}
              {!joined && state === 'Open' && <Button label="Join squad" variant="primary" isDisabled={busy}
                onClick={() => act(`${squadPath}/join`, 'You joined the squad.')} />}
              {user?.role === 'admin' && (
                <Button label="Remove squad" variant="destructive" isDisabled={busy} onClick={removeSquad} />
              )}
            </div>
            {change.error && <p className="form-error" role="alert">{change.error.message}</p>}
            <p className="detail-update" role="status">{busy ? 'Updating squad…' : ''}</p>
          </div>
        </section>

        <section className="surface roster">
          <h2>Players</h2>
          <p>{squad.playerIds.length} / {squad.playerLimit} players</p>
          <ul>
            {squad.playerIds.map((playerId) => {
              const name = squad.players.find(({ id }) => id === playerId)?.username ?? 'Player'
              return (
                <li key={playerId}>
                  <span>{name}{playerId === squad.hostId && <small>Host</small>}</span>
                  {isHost && playerId !== squad.hostId && (
                    <Button label={`Remove ${name}`} size="sm" variant="ghost" isDisabled={busy}
                      onClick={() => act(`${squadPath}/players/${playerId}`, `${name} was removed from the squad.`, 'DELETE')} />
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}
