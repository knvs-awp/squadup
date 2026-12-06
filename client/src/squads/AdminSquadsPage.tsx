import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import type { SquadResults } from './data'
import { Pager, QueryFeedback, SquadCard } from './Shared'

export function AdminSquadsPage() {
  const { user } = useAuth()
  const [page, setPage] = useState(1)
  const heading = useRef<HTMLHeadingElement>(null)
  const result = useQuery({
    queryKey: ['squads', user?.id, 'admin', page],
    queryFn: ({ signal }) => api<SquadResults>(`/squads/all?page=${page}&pageSize=9&order=desc`, { signal }),
  })

  return (
    <section aria-labelledby="admin-squads-heading">
      <div className="section-heading">
        <h1 id="admin-squads-heading" ref={heading} tabIndex={-1}>All squads</h1>
      </div>
      <QueryFeedback query={result} loading="Loading all squads..." failure="Could not load all squads." />
      {result.data && <>
        {result.data.squads.length ? <div className="squad-grid">
          {result.data.squads.map((squad) => <SquadCard key={squad.id} squad={squad} userId={user!.id} heading="h2" />)}
        </div> : <p className="surface panel-message" role="status">
          {result.data.pagination.total ? 'There are no squads on this page.' : 'No squads have been created yet.'}
        </p>}
        <Pager label="All squad pages" pagination={result.data.pagination} onPage={(next) => {
          heading.current?.focus()
          setPage(next)
        }} />
      </>}
    </section>
  )
}
