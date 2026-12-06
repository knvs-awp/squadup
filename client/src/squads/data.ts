import { useQuery } from '@tanstack/react-query'
import { api, ApiError } from '../api'
import { useAuth } from '../auth'

export type Game = {
  id: number
  title: string
  thumbnailUrl: string
  genre: string
  platform: string
}

export type Squad = {
  id: number
  title: string
  gameId: number
  hostId: number
  startsAt: string
  endsAt: string
  playerLimit: number
  playerIds: number[]
  status: 'active' | 'cancelled'
  game: Game
}

export type SquadDetail = Squad & { players: { id: number, username: string }[] }

export type Pagination = { page: number, pageSize: number, total: number, totalPages: number }
export type Catalog = { games: Game[], pagination: Pagination }
export type SquadResults = { squads: Squad[], pagination: Pagination }

export function useGameFilters(enabled = true) {
  return useQuery({
    queryKey: ['games', 'filters'],
    queryFn: ({ signal }) => api<{ genres: string[], platforms: string[] }>('/games/filters', { signal }),
    staleTime: 5 * 60_000,
    enabled,
  })
}

export function useSquad(id: string) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['squads', user?.id, 'detail', id],
    queryFn: ({ signal }) => api<{ squad: SquadDetail }>(`/squads/${encodeURIComponent(id)}`, { signal }),
  })
}

export function squadUnavailable(error: Error | null) {
  return error instanceof ApiError && (error.status === 400 || error.status === 404)
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function formatSchedule(date: string) {
  return dateFormat.format(new Date(date))
}

export function squadState(squad: Squad) {
  if (squad.status === 'cancelled') return 'Cancelled'
  if (Date.parse(squad.endsAt) <= Date.now()) return 'Ended'
  if (Date.parse(squad.startsAt) <= Date.now()) return 'In progress'
  return squad.playerIds.length >= squad.playerLimit ? 'Full' : 'Open'
}
