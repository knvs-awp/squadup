import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useQuery } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { api } from '../api'
import type { Catalog, Game } from './data'
import { GameCover, Pager, QueryFeedback } from './Shared'

export function GamePicker({ value, onChange, canClear = false, errorId, triggerRef }: {
  value: Game | null
  onChange: (game: Game | null) => void
  canClear?: boolean
  errorId?: string
  triggerRef?: (node: HTMLButtonElement | null) => void
}) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const term = search.trim()
  const params = new URLSearchParams({ page: String(page), pageSize: '8' })
  if (term) params.set('search', term)
  const catalog = useQuery({
    queryKey: ['games', 'picker', term, page],
    queryFn: ({ signal }) => api<Catalog>(`/games?${params}`, { signal }),
    enabled: open,
  })

  function closePicker() {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div className="game-picker" onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault()
        closePicker()
      }
    }}>
      <div className="picker-selection">
        <span role="status">{value?.title}</span>
        <Button type="button" ref={(node) => { trigger.current = node; triggerRef?.(node) }}
          label={value ? 'Change game' : 'Choose game'} variant="secondary"
          aria-expanded={open} aria-controls={id} aria-describedby={errorId} onClick={() => setOpen(!open)} />
        {value && canClear && <Button type="button" label="Clear game" variant="ghost" onClick={() => {
          onChange(null)
          trigger.current?.focus()
        }} />}
      </div>
      <div id={id} className="picker-results" hidden={!open}>
        {open && <>
          <TextInput ref={searchInput} label="Search games" value={search} type="search" hasAutoFocus width="100%"
            onChange={(value) => { setSearch(value.slice(0, 200)); setPage(1) }} />
          <QueryFeedback query={catalog} loading="Loading games…" failure="Could not load games." />
          {catalog.data && <>
            {catalog.data.games.length === 0 ? <p role="status">
              {page > 1 ? 'There are no games on this page.' : term ? 'No games match your search.' : 'The game catalog is empty.'}
            </p> : <ul className="game-options" aria-label="Games">
              {catalog.data.games.map(game => (
                <li key={game.id}>
                  <button type="button" className="game-option" onClick={() => { onChange(game); closePicker() }}>
                    <GameCover game={game} className="game-option-cover" />
                    <span><strong>{game.title}</strong><small>{game.genre} · {game.platform}</small></span>
                  </button>
                </li>
              ))}
            </ul>}
            <Pager label="Game pages" pagination={catalog.data.pagination} onPage={(next) => {
              searchInput.current?.focus()
              setPage(next)
            }} />
          </>}
        </>}
      </div>
    </div>
  )
}
