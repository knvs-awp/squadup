import { and, asc, count, desc, eq, gt, gte, lt, sql } from 'drizzle-orm'
import { z } from 'zod'
import type { openDatabase } from './db/connection.js'
import { games, squads } from './db/schema.js'
import { HttpError } from './http-error.js'
import { viewSquad } from './squads/service.js'

type Database = ReturnType<typeof openDatabase>

const integerParam = z.string().regex(/^\d+$/).transform(Number).pipe(z.int().nonnegative())
const filterText = z.string().trim().min(1).max(200)
const sharedParams = {
  page: integerParam.pipe(z.int().min(1).max(2_147_483_647)).default(1),
  pageSize: integerParam.pipe(z.int().min(1).max(100)).default(20),
  order: z.enum(['asc', 'desc']).default('asc'),
  genre: filterText.optional(),
  platform: filterText.optional(),
}
const gameParams = z.strictObject({
  ...sharedParams,
  search: filterText.optional(),
  sort: z.enum(['title', 'genre', 'platform']).default('title'),
})
const squadParams = z.strictObject({
  ...sharedParams,
  gameId: integerParam.pipe(z.int().positive()).optional(),
  date: z.iso.date().optional(),
  minSpots: integerParam.pipe(z.int().max(10)).optional(),
  sort: z.enum(['startsAt', 'title', 'availableSpots']).default('startsAt'),
})

function catalogFilters({ genre, platform }: { genre?: string, platform?: string }) {
  // FreeToGame lists multiple platforms in one comma-separated field.
  return and(
    genre ? sql`trim(${games.genre}) = ${genre} collate nocase` : undefined,
    platform ? sql`instr(',' || replace(lower(${games.platform}), ', ', ',') || ',', ',' || lower(${platform}) || ',') > 0` : undefined,
  )
}

function pagination(page: number, pageSize: number, total: number) {
  return { page, pageSize, total, totalPages: Math.ceil(total / pageSize) }
}

export function browseGameFilters(db: Database) {
  const catalog = db.selectDistinct({ genre: sql<string>`trim(${games.genre})`, platform: games.platform }).from(games).all()
  const genres = [...new Set(catalog.map((game) => game.genre))].filter(Boolean).sort()
  const platforms = [...new Set(catalog.flatMap((game) => game.platform.split(',').map((value) => value.trim())))]
    .filter(Boolean).sort()
  return { genres, platforms }
}

export function browseGames(db: Database, query: unknown) {
  const parsed = gameParams.safeParse(query)
  if (!parsed.success) throw new HttpError(400, 'Invalid game browse parameters')
  const { page, pageSize, search, sort, order } = parsed.data
  const where = and(
    catalogFilters(parsed.data),
    search ? sql`instr(lower(${games.title}), lower(${search})) > 0` : undefined,
  )
  const column = sql`${games[sort]} collate nocase`
  const direction = order === 'asc' ? asc : desc

  return db.transaction((tx) => {
    const [{ total }] = tx.select({ total: count() }).from(games).where(where).all()
    const rows = tx.select().from(games).where(where).orderBy(direction(column), games.id)
      .limit(pageSize).offset((page - 1) * pageSize).all()
    return { games: rows, pagination: pagination(page, pageSize, total) }
  })
}

export function browseSquads(db: Database, query: unknown, scope: 'upcoming' | 'all' = 'upcoming') {
  const parsed = squadParams.safeParse(query)
  if (!parsed.success) throw new HttpError(400, 'Invalid squad browse parameters')
  const { page, pageSize, sort, order, gameId, date, minSpots } = parsed.data
  const dayStart = date ? new Date(date + 'T00:00:00Z') : undefined
  const availableSpots = sql<number>`${squads.playerLimit} - 1 - json_array_length(${squads.joinedPlayerIds})`
  const where = and(
    scope === 'upcoming' ? and(eq(squads.status, 'active'), gt(squads.startsAt, new Date())) : undefined,
    catalogFilters(parsed.data),
    gameId === undefined ? undefined : eq(squads.gameId, gameId),
    dayStart && gte(squads.startsAt, dayStart),
    dayStart && lt(squads.startsAt, new Date(dayStart.getTime() + 86_400_000)),
    minSpots === undefined ? undefined : gte(availableSpots, minSpots),
  )
  const columns = { startsAt: squads.startsAt, title: sql`${squads.title} collate nocase`, availableSpots }
  const direction = order === 'asc' ? asc : desc
  const gameJoin = eq(games.id, squads.gameId)

  return db.transaction((tx) => {
    const [{ total }] = tx.select({ total: count() }).from(squads).innerJoin(games, gameJoin).where(where).all()
    const rows = tx.select({ squad: squads, game: games, availableSpots }).from(squads)
      .innerJoin(games, gameJoin).where(where).orderBy(direction(columns[sort]), squads.id)
      .limit(pageSize).offset((page - 1) * pageSize).all()
    return {
      squads: rows.map(({ squad, game, availableSpots }) => ({ ...viewSquad(squad), game, availableSpots })),
      pagination: pagination(page, pageSize, total),
    }
  })
}
