import { Button } from '@astryxdesign/core/Button'
import { Link } from 'react-router'
import { formatSchedule, squadState, type Game, type Pagination, type Squad } from './data'

export function QueryFeedback({ pending, error, retry }: { pending: boolean, error: Error | null, retry: () => void }) {
  if (pending) return <p className="panel-message" role="status">Loading…</p>
  if (!error) return null
  return (
    <div className="panel-message">
      <p className="form-error" role="alert">{error.message}</p>
      <Button type="button" label="Try again" variant="secondary" onClick={retry} />
    </div>
  )
}

export function Pager({ pagination, onPage }: { pagination: Pagination, onPage: (page: number) => void }) {
  if (pagination.totalPages <= 1 && pagination.page === 1) return null
  return (
    <nav className="pager" aria-label="Pagination">
      <Button type="button" label="Previous" variant="secondary" isDisabled={pagination.page <= 1}
        onClick={() => onPage(pagination.page - 1)} />
      <span>Page {pagination.page} of {Math.max(1, pagination.totalPages)}</span>
      <Button type="button" label="Next" variant="secondary" isDisabled={pagination.page >= pagination.totalPages}
        onClick={() => onPage(pagination.page + 1)} />
    </nav>
  )
}

export function GameCover({ game, className }: { game: Game, className: string }) {
  return (
    <div className={className}>
      <img src={game.thumbnailUrl} alt="" loading="lazy" decoding="async"
        onError={(event) => { event.currentTarget.hidden = true }} />
    </div>
  )
}

export function SquadCard({ squad, userId }: { squad: Squad, userId: number }) {
  const state = squadState(squad)
  const joined = squad.playerIds.includes(userId)
  return (
    <article className="squad-card">
      <GameCover key={squad.game.id} game={squad.game} className="squad-cover" />
      <div className="squad-card-body">
        <div className="card-meta">
          <span>{squad.game.title}</span>
          <span className={state === 'Open' ? 'pill pill-open' : 'pill'}>{state}</span>
        </div>
        <h2><Link to={`/squads/${squad.id}`}>{squad.title}</Link></h2>
        <p><time dateTime={squad.startsAt}>{formatSchedule(squad.startsAt)}</time></p>
        <div className="card-footer">
          <span>{squad.playerIds.length} / {squad.playerLimit} players</span>
          {joined && <span>{userId === squad.hostId ? 'Hosting' : 'Joined'}</span>}
        </div>
      </div>
    </article>
  )
}
