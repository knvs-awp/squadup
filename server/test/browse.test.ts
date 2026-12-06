import { hashSync } from 'bcryptjs'
import { expect } from 'chai'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { afterEach, beforeEach, describe, it } from 'mocha'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { openDatabase } from '../src/db/connection.js'
import { games, squads, users } from '../src/db/schema.js'

describe('browse', () => {
  const passwordHash = hashSync('password', 4)
  let db: ReturnType<typeof openDatabase>
  let app: ReturnType<typeof createApp>
  let agent: ReturnType<typeof request.agent>
  let date: string

  beforeEach(async () => {
    db = openDatabase(':memory:')
    migrate(db, { migrationsFolder: './drizzle' })
    db.insert(users).values([
      { id: 1, username: 'host', passwordHash },
      { id: 2, username: 'guest', passwordHash },
      { id: 3, username: 'admin', passwordHash, role: 'admin' },
    ]).run()
    const shooter = { genre: 'Shooter', thumbnailUrl: 'https://example.com/cover.jpg' }
    db.insert(games).values([
      { ...shooter, id: 1, title: 'Arena 100%', platform: 'PC (Windows), Web Browser' },
      { ...shooter, id: 2, title: 'Arena Two', genre: ' Shooter', platform: 'PC (Windows)' },
      { ...shooter, id: 3, title: 'Castle', genre: 'Strategy', platform: 'Web Browser' },
    ]).run()
    const midnight = new Date()
    midnight.setUTCDate(midnight.getUTCDate() + 7)
    midnight.setUTCHours(0, 0, 0, 0)
    date = midnight.toISOString().slice(0, 10)
    const upcoming = { gameId: 1, hostId: 1, startsAt: midnight, endsAt: new Date(+midnight + 3_600_000), playerLimit: 4 }
    db.insert(squads).values([
      { ...upcoming, id: 1, title: 'Beta', joinedPlayerIds: [2] },
      { ...upcoming, id: 2, title: 'Alpha' },
      { ...upcoming, id: 3, title: 'Full', gameId: 2, playerLimit: 2, joinedPlayerIds: [2] },
      { ...upcoming, id: 4, title: 'Tomorrow', startsAt: new Date(+midnight + 86_400_000), endsAt: new Date(+midnight + 90_000_000) },
      { ...upcoming, id: 5, title: 'Cancelled', status: 'cancelled' },
      { ...upcoming, id: 6, title: 'Past', startsAt: new Date(0), endsAt: new Date(1000) },
    ]).run()
    app = createApp({ db, sessionSecret: 'test-secret-for-the-squadup-browse-suite' })
    agent = request.agent(app)
    await agent.post('/auth/login').send({ username: 'host', password: 'password' }).expect(200)
  })

  afterEach(() => db.$client.close())

  it('combines title search, genre and a single platform for cross-platform games', async () => {
    const { body } = await agent.get('/games').query({ search: 'ARENA', genre: 'shooter', platform: 'web browser' }).expect(200)
    expect(body.games.map((game: { id: number }) => game.id)).to.deep.equal([1])
    expect(body.pagination).to.deep.equal({ page: 1, pageSize: 20, total: 1, totalPages: 1 })
    const allShooters = await agent.get('/games').query({ genre: 'Shooter' }).expect(200)
    expect(allShooters.body.games.map((game: { id: number }) => game.id)).to.deep.equal([1, 2])
    const literal = await agent.get('/games').query({ search: '%' }).expect(200)
    expect(literal.body.games).to.have.length(1)
  })

  it('lists distinct filter options, splitting cross-platform catalog entries', async () => {
    await request(app).get('/games/filters').expect(401)
    await agent.get('/games/filters').expect(200, {
      genres: ['Shooter', 'Strategy'],
      platforms: ['PC (Windows)', 'Web Browser'],
    })
  })

  it('sorts games before paging and keeps the total on an empty page', async () => {
    const query = { sort: 'title', order: 'desc', pageSize: 1 }
    const first = await agent.get('/games').query(query).expect(200)
    expect(first.body.games[0].title).to.equal('Castle')
    const second = await agent.get('/games').query({ ...query, page: 2 }).expect(200)
    expect(second.body.games[0].title).to.equal('Arena Two')
    const empty = await agent.get('/games').query({ ...query, page: 4 }).expect(200)
    expect(empty.body).to.deep.equal({ games: [], pagination: { page: 4, pageSize: 1, total: 3, totalPages: 3 } })
  })

  it('filters squads by game, genre, platform, UTC day and remaining capacity before paging', async () => {
    const query = { gameId: 1, genre: 'shooter', platform: 'Web Browser', date, minSpots: 2, sort: 'availableSpots', order: 'desc', pageSize: 1 }
    const first = await agent.get('/squads').query(query).expect(200)
    expect(first.body.squads[0]).to.include({ id: 2, availableSpots: 3 })
    expect(first.body.squads[0].game.title).to.equal('Arena 100%')
    const second = await agent.get('/squads').query({ ...query, page: 2 }).expect(200)
    expect(second.body.squads[0]).to.deep.include({ id: 1, availableSpots: 2, playerIds: [1, 2] })
    expect(second.body.pagination).to.deep.equal({ page: 2, pageSize: 1, total: 2, totalPages: 2 })
    for (const filter of [{ gameId: 3 }, { genre: 'Strategy' }, { platform: 'unknown' }, { minSpots: 4 }]) {
      const empty = await agent.get('/squads').query({ ...query, ...filter }).expect(200)
      expect(empty.body.pagination.total).to.equal(0)
    }
  })

  it('lists active upcoming squads in start time and ID order, including full squads by default', async () => {
    const { body } = await agent.get('/squads').expect(200)
    expect(body.squads.map((squad: { id: number }) => squad.id)).to.deep.equal([1, 2, 3, 4])
    expect(body.squads[2].availableSpots).to.equal(0)
    const sorted = await agent.get('/squads').query({ sort: 'title' }).expect(200)
    expect(sorted.body.squads[0].id).to.equal(2)
  })

  it('paginates all squads including past and cancelled squads for admins only', async () => {
    await request(app).get('/squads/all').expect(401)
    await agent.get('/squads/all').expect(403)
    const admin = request.agent(app)
    await admin.post('/auth/login').send({ username: 'admin', password: 'password' }).expect(200)
    await admin.get('/squads/all?pageSize=0').expect(400)
    const { body } = await admin.get('/squads/all?pageSize=2').expect(200)
    expect(body.squads.map((squad: { id: number }) => squad.id)).to.deep.equal([6, 1])
    expect(body.pagination).to.deep.equal({ page: 1, pageSize: 2, total: 6, totalPages: 3 })
    const last = await admin.get('/squads/all?pageSize=2&page=3').expect(200)
    expect(last.body.squads[0]).to.include({ id: 5, status: 'cancelled' })
    await admin.delete('/squads/5').expect(204)
    const updated = await admin.get('/squads/all?pageSize=2&page=3').expect(200)
    expect(updated.body.squads.map((squad: { id: number }) => squad.id)).to.deep.equal([4])
  })

  it('requires login and validates paging, sort and filter parameters', async () => {
    for (const path of ['/games', '/squads']) {
      await request(app).get(path).expect(401)
      for (const query of ['page=0', 'pageSize=101', 'page=1.5', 'sort=unknown', 'order=invalid', 'genre=A&genre=B']) {
        await agent.get(path + '?' + query).expect(400)
      }
    }
    for (const query of ['gameId=0', 'date=2030-02-30', 'minSpots=-1']) {
      await agent.get('/squads?' + query).expect(400)
    }
  })
})
