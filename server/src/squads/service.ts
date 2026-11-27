import { and, eq, gt, inArray, lt, ne, or, sql } from 'drizzle-orm'
import type { openDatabase } from '../db/connection.js'
import { games, squads, users } from '../db/schema.js'
import { HttpError } from '../http-error.js'

type Database = ReturnType<typeof openDatabase>
type Reader = Pick<Database, 'select'>
type Squad = typeof squads.$inferSelect
type SquadInput = Pick<Squad, 'gameId' | 'title' | 'startsAt' | 'endsAt' | 'playerLimit'>

function playerIds(squad: Pick<Squad, 'hostId' | 'joinedPlayerIds'>) {
  return [squad.hostId, ...squad.joinedPlayerIds]
}

export function viewSquad(squad: Squad) {
  const { joinedPlayerIds, ...fields } = squad
  return { ...fields, playerIds: playerIds(squad) }
}

function findSquad(db: Reader, id: number) {
  const squad = db.select().from(squads).where(eq(squads.id, id)).get()
  if (!squad) throw new HttpError(404, 'Squad not found')
  return squad
}

function requireHost(squad: Squad, userId: number) {
  if (squad.hostId !== userId) throw new HttpError(403, 'Only the host can do that')
}

function validateSchedule(startsAt: Date, endsAt: Date) {
  if (startsAt.getTime() <= Date.now()) throw new HttpError(400, 'Start time must be in the future')
  if (endsAt <= startsAt) throw new HttpError(400, 'End time must be after start time')
}

function requireGame(db: Reader, id: number) {
  if (!db.select({ id: games.id }).from(games).where(eq(games.id, id)).get()) {
    throw new HttpError(404, 'Game not found')
  }
}

function requireAvailablePlayers(
  db: Reader,
  ids: number[],
  startsAt: Date,
  endsAt: Date,
  exceptSquadId?: number,
) {
  const overlapping = db.select({ hostId: squads.hostId, joinedPlayerIds: squads.joinedPlayerIds })
    .from(squads)
    .where(and(
      eq(squads.status, 'active'),
      lt(squads.startsAt, endsAt),
      gt(squads.endsAt, startsAt),
      exceptSquadId === undefined ? undefined : ne(squads.id, exceptSquadId),
    )).all()

  if (overlapping.some((squad) => playerIds(squad).some((id) => ids.includes(id)))) {
    throw new HttpError(409, 'A player is already in an overlapping squad')
  }
}

function removeFromRoster(squad: Squad, userId: number) {
  if (squad.hostId === userId) throw new HttpError(409, 'The host can only cancel the squad')
  if (!squad.joinedPlayerIds.includes(userId)) throw new HttpError(404, 'Player not found in this squad')
  return { joinedPlayerIds: squad.joinedPlayerIds.filter((id) => id !== userId) }
}

export function createSquadService(db: Database) {
  function changeSquad(id: number, change: (tx: Reader, squad: Squad) => Partial<Squad>) {
    return db.transaction((tx) => {
      const changes = change(tx, findSquad(tx, id))
      return viewSquad(tx.update(squads).set(changes).where(eq(squads.id, id)).returning().get())
    }, { behavior: 'immediate' })
  }

  return {
    get(id: number) {
      return db.transaction((tx) => {
        const squad = viewSquad(findSquad(tx, id))
        const game = tx.select().from(games).where(eq(games.id, squad.gameId)).get()
        const players = tx.select({ id: users.id, username: users.username }).from(users)
          .where(inArray(users.id, squad.playerIds)).all()
        return { ...squad, game, players }
      })
    },

    listMine(userId: number) {
      return db.select({ squad: squads, game: games }).from(squads)
        .innerJoin(games, eq(squads.gameId, games.id)).where(or(
          eq(squads.hostId, userId),
          sql`exists (select 1 from json_each(${squads.joinedPlayerIds}) as player where player.value = ${userId})`,
        )).orderBy(squads.startsAt, squads.id).all().map(({ squad, game }) => ({ ...viewSquad(squad), game }))
    },

    create(hostId: number, input: SquadInput) {
      return db.transaction((tx) => {
        validateSchedule(input.startsAt, input.endsAt)
        requireGame(tx, input.gameId)
        requireAvailablePlayers(tx, [hostId], input.startsAt, input.endsAt)
        return viewSquad(tx.insert(squads).values({ ...input, hostId }).returning().get())
      }, { behavior: 'immediate' })
    },

    update(id: number, hostId: number, input: Partial<SquadInput>) {
      return changeSquad(id, (tx, squad) => {
        requireHost(squad, hostId)
        if (squad.status === 'cancelled') throw new HttpError(409, 'The squad was cancelled')

        const { startsAt, endsAt, playerLimit } = { ...squad, ...input }
        validateSchedule(startsAt, endsAt)
        if (playerLimit < playerIds(squad).length) {
          throw new HttpError(409, 'Player limit is below the current player count')
        }

        if (input.gameId !== undefined) requireGame(tx, input.gameId)
        if (input.startsAt !== undefined || input.endsAt !== undefined) {
          requireAvailablePlayers(tx, playerIds(squad), startsAt, endsAt, id)
        }

        return input
      })
    },

    cancel(id: number, hostId: number) {
      return changeSquad(id, (_tx, squad) => {
        requireHost(squad, hostId)
        return { status: 'cancelled' }
      })
    },

    remove(id: number, role: typeof users.$inferSelect.role) {
      if (role !== 'admin') throw new HttpError(403, 'Only admins can remove squads')
      const result = db.delete(squads).where(eq(squads.id, id)).run()
      if (result.changes === 0) throw new HttpError(404, 'Squad not found')
    },

    join(id: number, userId: number) {
      return changeSquad(id, (tx, squad) => {
        if (squad.status === 'cancelled') throw new HttpError(409, 'The squad was cancelled')
        if (squad.startsAt.getTime() <= Date.now()) throw new HttpError(409, 'The squad has already started')

        const ids = playerIds(squad)
        if (ids.includes(userId)) throw new HttpError(409, 'You are already in this squad')
        if (ids.length >= squad.playerLimit) throw new HttpError(409, 'The squad is full')

        requireAvailablePlayers(tx, [userId], squad.startsAt, squad.endsAt, id)
        return { joinedPlayerIds: [...squad.joinedPlayerIds, userId] }
      })
    },

    leave(id: number, userId: number) {
      return changeSquad(id, (_tx, squad) => removeFromRoster(squad, userId))
    },

    removePlayer(id: number, hostId: number, userId: number) {
      return changeSquad(id, (_tx, squad) => {
        requireHost(squad, hostId)
        return removeFromRoster(squad, userId)
      })
    },
  }
}
