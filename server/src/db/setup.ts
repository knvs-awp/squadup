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
  { username: 'demo-admin', role: 'admin' },
] as const

const hour = 60 * 60 * 1000
const databasePath = process.env.DATABASE_PATH?.trim() || 'squadup.sqlite'
const db = openDatabase(databasePath)

try {
  migrate(db, { migrationsFolder: './drizzle' })
  const hasGames = db.select({ id: games.id }).from(games).limit(1).get() !== undefined
  const catalog = hasGames ? undefined : await fetchGameCatalog()

  const importedGames = db.transaction((tx) => {
    const imported = catalog
      ? tx.insert(games).values(catalog).onConflictDoNothing({ target: games.id }).run().changes
      : 0

    const [alex, jamie] = demoAccounts.map((account) => {
      const existing = tx.select({ id: users.id }).from(users)
        .where(eq(users.username, account.username)).get()

      return existing ?? tx.insert(users).values({
        ...account,
        passwordHash: hashSync('squadup-demo', 10),
      }).returning({ id: users.id }).get()
    })

    const game = tx.select({ id: games.id }).from(games).orderBy(games.id).limit(1).get()
    if (!game) {
      throw new Error('At least one game is required to seed demo squads')
    }

    const now = Date.now()
    const demoSquads = [
      { title: 'Ranked game night', hostId: alex.id, startOffset: 24 * hour },
      { title: 'Casual game night', hostId: jamie.id, startOffset: -24 * hour },
    ]

    for (const { title, hostId, startOffset } of demoSquads) {
      const existing = tx.select({ id: squads.id }).from(squads)
        .where(and(eq(squads.title, title), eq(squads.hostId, hostId))).get()

      if (!existing) {
        const start = now + startOffset
        tx.insert(squads).values({
          title,
          hostId,
          gameId: game.id,
          startsAt: new Date(start),
          endsAt: new Date(start + 2 * hour),
          playerLimit: 5,
        }).run()
      }
    }

    return imported
  }, { behavior: 'immediate' })

  console.log(`Database ready at ${databasePath}. Imported ${importedGames} games.`)
} finally {
  db.$client.close()
}
