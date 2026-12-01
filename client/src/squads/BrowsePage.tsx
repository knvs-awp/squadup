import { Button } from '@astryxdesign/core/Button'
import { Selector } from '@astryxdesign/core/Selector'
import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api'
import { useAuth } from '../auth'
import { useGameFilters, type Game, type SquadResults } from './data'
import { GamePicker } from './GamePicker'
import { Pager, QueryFeedback, SquadCard } from './Shared'

const defaultFilters = { genre: '', platform: '', date: '', minSpots: '', sort: 'startsAt:asc' }

export function BrowsePage() {
  const { user } = useAuth()
  const options = useGameFilters()
  const [filters, setFilters] = useState(defaultFilters)
  const [game, setGame] = useState<Game | null>(null)
  const [page, setPage] = useState(1)
  const resultsHeading = useRef<HTMLHeadingElement>(null)
  const hasFilters = Boolean(game || filters.genre || filters.platform || filters.date || filters.minSpots)
  const [sort, order] = filters.sort.split(':')
  const params = new URLSearchParams({ page: String(page), pageSize: '9', sort, order })
  if (game) params.set('gameId', String(game.id))
  for (const key of ['genre', 'platform', 'date', 'minSpots'] as const) {
    if (filters[key]) params.set(key, filters[key])
  }
  const query = params.toString()
  const browse = useQuery({
    queryKey: ['squads', user?.id, 'browse', query],
    queryFn: ({ signal }) => api<SquadResults>(`/squads?${query}`, { signal }),
  })

  function changeFilter(key: keyof typeof filters, value: string) {
    setFilters({ ...filters, [key]: value })
    setPage(1)
  }

  function resetFilters() {
    setFilters(defaultFilters)
    setGame(null)
    setPage(1)
  }

  return (
    <>
      <section className="browse-intro">
        <div>
          <h1>Find your squad.</h1>
          <p>Pick a game and find a time to play.</p>
        </div>
        <Link className="action-link" to="/squads/new">Create squad</Link>
      </section>

      <section className="squad-filters surface" aria-label="Squad filters">
        <GamePicker value={game} canClear onChange={(value) => { setGame(value); setPage(1) }} />
        <div className="filter-grid">
          <Selector label="Genre" options={['All genres', ...(options.data?.genres ?? [])]}
            value={filters.genre || 'All genres'} isDisabled={!options.data} width="100%"
            controlStyle={{ minHeight: '2.5rem' }} hasSearch searchPlaceholder="Search genres"
            placement="below" presentation="adaptive"
            onChange={(genre) => changeFilter('genre', genre === 'All genres' ? '' : genre)} />
          <div className="filter-field">
            <label htmlFor="filter-platform">Platform</label>
            <select id="filter-platform" value={filters.platform} disabled={!options.data}
              onChange={(e) => changeFilter('platform', e.target.value)}>
              <option value="">All platforms</option>
              {options.data?.platforms.map((platform) => <option key={platform}>{platform}</option>)}
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="filter-date">Start date (UTC)</label>
            <input id="filter-date" type="date" value={filters.date} onChange={(e) => changeFilter('date', e.target.value)} />
          </div>
          <div className="filter-field">
            <label htmlFor="filter-spots">Open spots</label>
            <select id="filter-spots" value={filters.minSpots} onChange={(e) => changeFilter('minSpots', e.target.value)}>
              <option value="">Any capacity</option>
              {Array.from({ length: 9 }, (_, index) => index + 1).map((count) => (
                <option key={count} value={count}>{count} or more</option>
              ))}
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="filter-sort">Sort by</label>
            <select id="filter-sort" value={filters.sort} onChange={(e) => changeFilter('sort', e.target.value)}>
              <option value="startsAt:asc">Soonest start</option>
              <option value="startsAt:desc">Latest start</option>
              <option value="availableSpots:desc">Most open spots</option>
              <option value="title:asc">Squad name</option>
            </select>
          </div>
        </div>
        <QueryFeedback query={options} loading="Loading genre and platform filters…" failure="Could not load filters." />
      </section>

      <section className="results" aria-labelledby="browse-results">
        <div className="section-heading">
          <h2 id="browse-results" ref={resultsHeading} tabIndex={-1}>Upcoming squads</h2>
          <Button label="Reset filters" variant="ghost" onClick={resetFilters} />
        </div>
        <QueryFeedback query={browse} loading="Loading upcoming squads…" failure="Could not load upcoming squads." />
        {browse.data && <>
          {browse.data.squads.length === 0
            ? <p className="surface panel-message" role="status">
              {page > 1 ? 'There are no squads on this page.' : hasFilters ? 'No squads match these filters.' : 'No upcoming squads yet.'}
            </p>
            : <div className="squad-grid">{browse.data.squads.map((squad) => (
              <SquadCard key={squad.id} squad={squad} userId={user!.id} heading="h3" />
            ))}</div>}
          <Pager label="Squad pages" pagination={browse.data.pagination} onPage={(next) => {
            resultsHeading.current?.focus()
            setPage(next)
          }} />
        </>}
      </section>
    </>
  )
}

export function MySquadsPage() {
  const { user } = useAuth()
  const mine = useQuery({
    queryKey: ['squads', user?.id, 'mine'],
    queryFn: ({ signal }) => api<Pick<SquadResults, 'squads'>>('/squads/mine', { signal }),
  })

  return (
    <section className="results">
      <div className="section-heading"><h1>My squads</h1><Link className="action-link" to="/squads/new">Create squad</Link></div>
      <QueryFeedback query={mine} loading="Loading your squads…" failure="Could not load your squads." />
      {mine.data && (mine.data.squads.length === 0
        ? <div className="surface panel-message">
          <p role="status">You haven’t joined or created any squads yet.</p>
          <Link to="/">Browse squads</Link>
        </div>
        : <div className="squad-grid">{mine.data.squads.map((squad) => (
          <SquadCard key={squad.id} squad={squad} userId={user!.id} heading="h2" />
        ))}</div>)}
    </section>
  )
}
