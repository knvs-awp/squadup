import { Button } from '@astryxdesign/core/Button'
import { Selector } from '@astryxdesign/core/Selector'
import { useId } from 'react'
import { Link } from 'react-router'
import { formatSchedule, squadState, type Game, type Pagination, type Squad } from './data'

const anyValue = 'any'

// Dropdown for filters and sorting. `allLabel` adds a first option that maps to an empty value.
export function FilterSelect({ label, allLabel, options, value, onChange, searchPlaceholder }: {
  label: string
  allLabel?: string
  options?: (string | { value: string, label: string })[]
  value: string
  onChange: (value: string) => void
  searchPlaceholder?: string
}) {
  const choices = allLabel ? [{ value: anyValue, label: allLabel }, ...(options ?? [])] : options ?? []
  return <Selector label={label} options={choices} value={allLabel && !value ? anyValue : value}
    isDisabled={!options} width="100%" controlStyle={{ minHeight: '2.5rem' }}
    hasSearch={Boolean(searchPlaceholder)} searchPlaceholder={searchPlaceholder} placement="below"
    presentation="adaptive" onChange={(next) => onChange(next === anyValue ? '' : next)} />
}

export function QueryFeedback({ query, loading, failure, canRetry = true }: {
  query: { isPending: boolean, isFetching: boolean, error: Error | null, refetch: () => unknown }
  loading: string
  failure: string
  canRetry?: boolean
}) {
  if (query.isPending) return <p className="surface panel-message" role="status">{loading}</p>
  if (!query.error) return null
  return (
    <div className="surface panel-message query-error">
      <p className="form-error" role="alert"><strong>{failure}</strong> {query.error.message}</p>
      {canRetry && <Button type="button" label="Try again" variant="secondary"
        isDisabled={query.isFetching} onClick={() => void query.refetch()} />}
    </div>
  )
}

export function Pager({ label, pagination, onPage }: {
  label: string
  pagination: Pagination
  onPage: (page: number) => void
}) {
  if (pagination.totalPages <= 1 && pagination.page === 1) return null
  return (
    <nav className="pager" aria-label={label}>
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

export function SquadCard({ squad, userId, heading: Heading }: { squad: Squad, userId: number, heading: 'h2' | 'h3' }) {
  const id = useId()
  const state = squadState(squad)
  const joined = squad.playerIds.includes(userId)
  return (
    <article className="squad-card">
      <Link className="squad-card-link" to={`/squads/${squad.id}`} aria-labelledby={`${id}-view ${id}-title`}>
        <GameCover key={squad.game.id} game={squad.game} className="squad-cover" />
        <div className="squad-card-body">
          <div className="card-meta">
            <span>{squad.game.title}</span>
            <span className={state === 'Open' ? 'pill pill-open' : 'pill'}>{state}</span>
          </div>
          <Heading className="squad-title" id={`${id}-title`}>{squad.title}</Heading>
          <p><time dateTime={squad.startsAt}>{formatSchedule(squad.startsAt)}</time></p>
          <div className="card-footer">
            <span>{squad.playerIds.length} / {squad.playerLimit} players{joined && <><br />{userId === squad.hostId ? 'Hosting' : 'Joined'}</>}</span>
            <span className="squad-card-view" id={`${id}-view`}>View squad <span aria-hidden="true">→</span></span>
          </div>
        </div>
      </Link>
    </article>
  )
}
