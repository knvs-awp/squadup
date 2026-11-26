import { Button } from '@astryxdesign/core/Button'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { api } from '../api'
import { useAuth } from '../auth'
import { formatSchedule, squadState, useSquad } from './data'
import { GameCover, QueryFeedback } from './Shared'

export function SquadPage() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const query = useSquad(id)
  const queryClient = useQueryClient()
  const change = useMutation({
    mutationFn: ({ action, method }: { action: string, method: 'POST' | 'DELETE' }) =>
      api(`/squads/${id}/${action}`, { method }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['squads', user?.id] }),
  })

  function act(action: string, method: 'POST' | 'DELETE' = 'POST') {
    change.mutate({ action, method })
  }

  if (!query.data) {
    return <>
      <Link className="back-link" to="/">Browse squads</Link>
      <QueryFeedback pending={query.isPending} error={query.error} retry={() => void query.refetch()} />
    </>
  }

  const { squad } = query.data
  const isHost = user!.id === squad.hostId
  const joined = squad.playerIds.includes(user!.id)
  const state = squadState(squad)
  const busy = change.isPending

  return (
    <div className="detail-page">
      <Link className="back-link" to="/">Browse squads</Link>
      <div className="detail-layout">
        <section className="surface detail-summary">
          <GameCover key={squad.game.id} game={squad.game} className="detail-cover" />
          <div className="detail-body">
            <div className="card-meta"><span>{squad.game.title}</span><span className="pill">{state}</span></div>
            <h1>{squad.title}</h1>
            <p>{squad.game.genre} · {squad.game.platform}</p>
            <dl className="schedule">
              <div><dt>Starts</dt><dd><time dateTime={squad.startsAt}>{formatSchedule(squad.startsAt)}</time></dd></div>
              <div><dt>Ends</dt><dd><time dateTime={squad.endsAt}>{formatSchedule(squad.endsAt)}</time></dd></div>
            </dl>
            <div className="squad-actions">
              {isHost && (state === 'Open' || state === 'Full') && (
                <Link className="action-link" to={`/squads/${id}/edit`}>Edit squad</Link>
              )}
              {isHost && squad.status === 'active' && (
                <Button label="Cancel squad" variant="destructive" isDisabled={busy}
                  onClick={() => { if (window.confirm('Cancel this squad?')) act('cancel') }} />
              )}
              {!isHost && joined && <Button label="Leave squad" variant="secondary" isDisabled={busy} onClick={() => act('leave')} />}
              {!joined && state === 'Open' && <Button label="Join squad" variant="primary" isDisabled={busy} onClick={() => act('join')} />}
            </div>
            {change.error && <p className="form-error" role="alert">{change.error.message}</p>}
            {change.isPending && <p role="status">Updating squad…</p>}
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
                      onClick={() => act(`players/${playerId}`, 'DELETE')} />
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
