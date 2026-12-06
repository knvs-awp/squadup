import '../env.js'
import { hashSync } from 'bcryptjs'
import { and, eq } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { z } from 'zod'
import { openDatabase } from './connection.js'
import { games, squads, users } from './schema.js'

const gameCatalogSchema = z.array(z.object({
  id: z.number().int().positive(),
  title: z.string().min(1),
  thumbnail: z.url(),
  genre: z.string().min(1),
  platform: z.string().min(1),
})).min(1)

async function fetchGameCatalog() {
  const response = await fetch('https://www.freetogame.com/api/games', {
    signal: AbortSignal.timeout(15_000),
  })

  if (!response.ok) {
    throw new Error(`FreeToGame returned HTTP ${response.status}`)
  }

  return gameCatalogSchema.parse(await response.json()).map(({ thumbnail, ...game }) => ({
    ...game,
    thumbnailUrl: thumbnail,
  }))
}

const demoAccounts = [
  { username: 'demo-alex', role: 'player' },
  { username: 'demo-jamie', role: 'player' },
  { username: 'demo-sam', role: 'player' },
  { username: 'demo-riley', role: 'player' },
  { username: 'demo-max', role: 'player' },
  { username: 'demo-taylor', role: 'player' },
  { username: 'demo-admin', role: 'admin' },
] as const

type Player = 'alex' | 'jamie' | 'sam' | 'riley' | 'max' | 'taylor'

// Upcoming squads use separate evening slots, so no player is in two overlapping squads.
const demoSquads: {
  title: string, host: Player, players: Player[], game: number,
  day: number, hour: number, limit: number, cancelled?: boolean
}[] = [
  { title: 'Ranked game night', host: 'alex', players: ['jamie', 'sam'], game: 0, day: 1, hour: 18, limit: 5 },
  { title: 'Chill co-op run', host: 'riley', players: ['max', 'taylor', 'sam'], game: 1, day: 1, hour: 21, limit: 4 },
  { title: 'Weekend warm-up', host: 'sam', players: [], game: 2, day: 2, hour: 18, limit: 6 },
  { title: 'Duo queue', host: 'jamie', players: ['alex'], game: 0, day: 2, hour: 21, limit: 2 },
  { title: 'Beginners welcome', host: 'taylor', players: ['riley', 'max'], game: 3, day: 3, hour: 18, limit: 10 },
  { title: 'Late night raid', host: 'max', players: ['alex', 'jamie', 'sam', 'riley', 'taylor'], game: 4, day: 3, hour: 21, limit: 8 },
  { title: 'Strategy session', host: 'alex', players: [], game: 5, day: 4, hour: 18, limit: 4 },
  { title: 'Tournament practice', host: 'riley', players: ['sam', 'taylor'], game: 1, day: 4, hour: 21, limit: 6 },
  { title: 'Quick matches', host: 'jamie', players: ['max', 'taylor'], game: 6, day: 5, hour: 18, limit: 3 },
  { title: 'Squad up for ranked', host: 'sam', players: ['alex'], game: 2, day: 5, hour: 21, limit: 5 },
  { title: 'Sunday session', host: 'taylor', players: ['jamie'], game: 7, day: 6, hour: 18, limit: 4 },
  { title: 'Final push', host: 'max', players: ['riley'], game: 3, day: 6, hour: 21, limit: 6 },
  { title: 'Casual game night', host: 'jamie', players: ['alex', 'sam'], game: 2, day: -1, hour: 20, limit: 5 },
  { title: 'Last week scrims', host: 'sam', players: ['riley', 'max'], game: 4, day: -5, hour: 20, limit: 4 },
  { title: 'Cancelled meetup', host: 'riley', players: ['taylor'], game: 5, day: 3, hour: 15, limit: 4, cancelled: true },
]

// Local time on the given day from today, so squads land in the evening.
function startAt(day: number, hour: number) {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() + day)
  date.setHours(hour)
  return date
}

const db = openDatabase()

try {
  migrate(db, { migrationsFolder: './drizzle' })
  const hasGames = db.select({ id: games.id }).from(games).limit(1).get() !== undefined
  const catalog = hasGames ? undefined : await fetchGameCatalog()

  const importedGames = db.transaction((tx) => {
    const imported = catalog
      ? tx.insert(games).values(catalog).onConflictDoNothing({ target: games.id }).run().changes
      : 0

    const userIds = new Map<string, number>()
    for (const account of demoAccounts) {
      const existing = tx.select({ id: users.id }).from(users)
        .where(eq(users.username, account.username)).get()

      const user = existing ?? tx.insert(users).values({
        ...account,
        passwordHash: hashSync('squadup-demo', 10),
      }).returning({ id: users.id }).get()
      userIds.set(account.username, user.id)
    }
    const idOf = (player: Player) => userIds.get(`demo-${player}`)!

    // Pick the first game of each genre, mostly PC plus two browser games, so the filters have variety.
    const catalogGames = tx.select().from(games).orderBy(games.id).all()
    const firstPerGenre = (platform: string) => {
      const ids = new Map<string, number>()
      for (const game of catalogGames.filter((game) => game.platform.includes(platform))) {
        if (!ids.has(game.genre.trim())) ids.set(game.genre.trim(), game.id)
      }
      return [...ids.values()]
    }
    const seedGames = [...firstPerGenre('Windows').slice(0, 6), ...firstPerGenre('Web Browser').slice(0, 2)]
    if (seedGames.length === 0) {
      throw new Error('At least one game is required to seed demo squads')
    }

    for (const squad of demoSquads) {
      const hostId = idOf(squad.host)
      const existing = tx.select({ id: squads.id }).from(squads)
        .where(and(eq(squads.title, squad.title), eq(squads.hostId, hostId))).get()

      if (!existing) {
        const startsAt = startAt(squad.day, squad.hour)
        tx.insert(squads).values({
          title: squad.title,
          hostId,
          gameId: seedGames[squad.game % seedGames.length],
          startsAt,
          endsAt: new Date(startsAt.getTime() + 2.5 * 60 * 60 * 1000),
          playerLimit: squad.limit,
          status: squad.cancelled ? 'cancelled' : 'active',
          joinedPlayerIds: squad.players.map(idOf),
        }).run()
      }
    }

    return imported
  }, { behavior: 'immediate' })

  console.log(`Database ready at ${db.$client.name}. Imported ${importedGames} games.`)
} finally {
  db.$client.close()
}
