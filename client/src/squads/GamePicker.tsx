import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useQuery } from '@tanstack/react-query'
import { useDeferredValue, useId, useState } from 'react'
import { api } from '../api'
import type { Catalog, Game } from './data'
import { GameCover, Pager, QueryFeedback } from './Shared'

export function GamePicker({ value, onChange, canClear = false }: {
  value: Game | null
  onChange: (game: Game | null) => void
  canClear?: boolean
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const term = useDeferredValue(search.trim())
  const params = new URLSearchParams({ page: String(page), pageSize: '8' })
  if (term) params.set('search', term)
  const catalog = useQuery({
    queryKey: ['games', 'picker', term, page],
    queryFn: ({ signal }) => api<Catalog>(`/games?${params}`, { signal }),
    enabled: open,
  })

  return (
    <div className="game-picker">
      <div className="picker-selection">
        {value && <span>{value.title}</span>}
        <Button type="button" label={value ? 'Change game' : 'Choose game'} variant="secondary"
          aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} />
        {value && canClear && <Button type="button" label="Clear game" variant="ghost" onClick={() => onChange(null)} />}
      </div>
      <div id={id} className="picker-results" hidden={!open}>
        {open && <>
          <TextInput label="Search games" value={search} type="search" hasAutoFocus width="100%"
            onChange={(value) => { setSearch(value.slice(0, 200)); setPage(1) }} />
          <QueryFeedback pending={catalog.isPending} error={catalog.error} retry={() => void catalog.refetch()} />
          {catalog.data && <>
            {catalog.data.games.length === 0 && <p role="status">No games match your search.</p>}
            <ul className="game-options">
              {catalog.data.games.map(game => (
                <li key={game.id}>
                  <button type="button" className="game-option" onClick={() => { onChange(game); setOpen(false) }}>
                    <GameCover game={game} className="game-option-cover" />
                    <span><strong>{game.title}</strong><small>{game.genre} · {game.platform}</small></span>
                  </button>
                </li>
              ))}
            </ul>
            <Pager pagination={catalog.data.pagination} onPage={setPage} />
          </>}
        </>}
      </div>
    </div>
  )
}
