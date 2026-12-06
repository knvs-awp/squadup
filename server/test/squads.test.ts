import { hashSync } from 'bcryptjs'
import { expect } from 'chai'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { afterEach, beforeEach, describe, it } from 'mocha'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { openDatabase } from '../src/db/connection.js'
import { games, squads, users } from '../src/db/schema.js'

const hour = 60 * 60 * 1000
const password = 'test-password'
const passwordHash = hashSync(password, 4)

describe('squads', () => {
  let db: ReturnType<typeof openDatabase>
  let app: ReturnType<typeof createApp>
  let now: number

  beforeEach(() => {
    now = Date.now()
    db = openDatabase(':memory:')
    migrate(db, { migrationsFolder: './drizzle' })
    db.insert(users).values([
      { id: 1, username: 'host', passwordHash },
      { id: 2, username: 'player', passwordHash },
      { id: 3, username: 'other', passwordHash },
      { id: 4, username: 'admin', passwordHash, role: 'admin' },
    ]).run()
    db.insert(games).values({
      id: 10,
      title: 'Test Game',
      thumbnailUrl: 'https://example.com/game.jpg',
      genre: 'Shooter',
      platform: 'PC (Windows)',
    }).run()
    app = createApp({ db, sessionSecret: 'test-secret-for-the-squadup-squad-suite' })
  })

  afterEach(() => {
    db.$client.close()
  })

  async function signIn(username: string) {
    const agent = request.agent(app)
    await agent.post('/auth/login').send({ username, password }).expect(200)
    return agent
  }

  function schedule(startHour = 24, endHour = 26) {
    return {
      startsAt: new Date(now + startHour * hour).toISOString(),
      endsAt: new Date(now + endHour * hour).toISOString(),
    }
  }

  function squadInput() {
    return { gameId: 10, title: 'Game night', playerLimit: 3, ...schedule() }
  }

  async function create(host: Awaited<ReturnType<typeof signIn>>, input = squadInput()) {
    const response = await host.post('/squads').send(input).expect(201)
    return `/squads/${response.body.squad.id}`
  }

  it('creates and reads a squad, counts the host, and lets the host edit it', async () => {
    const host = await signIn('host')
    const path = await create(host)

    const detail = await host.get(path).expect(200)
    expect(detail.body.squad).to.deep.include({ ...squadInput(), hostId: 1, playerIds: [1], status: 'active' })
    expect(detail.body.squad.game).to.include({ id: 10, title: 'Test Game' })
    expect(detail.body.squad.players).to.deep.equal([{ id: 1, username: 'host' }])

    const updated = await host.patch(path).send({ title: 'Late ranked', playerLimit: 4 }).expect(200)
    expect(updated.body.squad).to.include({ title: 'Late ranked', playerLimit: 4 })
    await host.get('/squads/mine').expect(200, { squads: [{ ...updated.body.squad, game: detail.body.squad.game }] })
    await host.post(`${path}/leave`).expect(409, { error: 'The host can only cancel the squad' })
  })

  it('requires authentication and reports unknown squads', async () => {
    await request(app).get('/squads/mine').expect(401)
    await request(app).post('/squads').send(squadInput()).expect(401)
    const player = await signIn('player')
    await player.get('/squads/999').expect(404, { error: 'Squad not found' })
  })

  it('validates IDs, input, start and end times, and the selected game', async () => {
    const host = await signIn('host')
    await host.get('/squads/1e2').expect(400, { error: 'Invalid squad ID' })
    await host.post('/squads').send({ ...squadInput(), title: ' ' }).expect(400)
    await host.post('/squads').send({ ...squadInput(), playerLimit: 11 }).expect(400)
    await host.post('/squads').send({ ...squadInput(), hostId: 2 }).expect(400)
    await host.post('/squads').send({ ...squadInput(), ...schedule(-2, -1) })
      .expect(400, { error: 'Start time must be in the future' })
    await host.post('/squads').send({ ...squadInput(), ...schedule(26, 24) })
      .expect(400, { error: 'End time must be after start time' })
    await host.post('/squads').send({ ...squadInput(), gameId: 999 }).expect(404, { error: 'Game not found' })
    const path = await create(host)
    await host.patch(path).send({}).expect(400)
  })

  it('lets players join and leave, and lets only the host remove players', async () => {
    const host = await signIn('host')
    const player = await signIn('player')
    const path = await create(host)

    const joined = await player.post(`${path}/join`).expect(200)
    expect(joined.body.squad.playerIds).to.deep.equal([1, 2])
    const mine = await player.get('/squads/mine').expect(200)
    expect(mine.body.squads).to.have.length(1)
    expect(mine.body.squads[0]).to.deep.include(joined.body.squad)
    expect(mine.body.squads[0].game.title).to.equal('Test Game')
    await player.post(`${path}/join`).expect(409, { error: 'You are already in this squad' })
    await player.patch(path).send({ title: 'not the host' }).expect(403)
    await player.post(`${path}/cancel`).expect(403)
    await player.delete(`${path}/players/2`).expect(403)

    const left = await player.post(`${path}/leave`).expect(200)
    expect(left.body.squad.playerIds).to.deep.equal([1])
    await player.get('/squads/mine').expect(200, { squads: [] })
    await player.post(`${path}/join`).expect(200)
    const removed = await host.delete(`${path}/players/2`).expect(200)
    expect(removed.body.squad.playerIds).to.deep.equal([1])
    await host.delete(`${path}/players/2`).expect(404)
    await host.delete(`${path}/players/1`).expect(409)
  })

  it('requires an admin session to remove a squad', async () => {
    const host = await signIn('host')
    const player = await signIn('player')
    const admin = await signIn('admin')
    const path = await create(host)

    await request(app).delete(path).expect(401)
    await host.delete(path).expect(403, { error: 'Only admins can remove squads' })
    await player.delete(path).expect(403, { error: 'Only admins can remove squads' })
    await admin.delete('/squads/1e2').expect(400, { error: 'Invalid squad ID' })
    await host.get(path).expect(200)
  })

  it('removes a squad hosted by another user from browse and member lists without reusing its ID', async () => {
    const host = await signIn('host')
    const player = await signIn('player')
    const admin = await signIn('admin')
    const path = await create(host)
    await player.post(`${path}/join`).expect(200)

    await admin.delete(path).expect(204)
    await host.get(path).expect(404, { error: 'Squad not found' })
    await host.get('/squads/mine').expect(200, { squads: [] })
    await player.get('/squads/mine').expect(200, { squads: [] })
    const browse = await player.get('/squads').expect(200)
    expect(browse.body.squads).to.deep.equal([])

    const replacement = await create(host)
    expect(replacement).to.not.equal(path)
    await admin.delete(path).expect(404, { error: 'Squad not found' })
    await player.post(`${replacement}/join`).expect(200)
  })

  it('rejects reducing the limit below the current player count', async () => {
    const host = await signIn('host')
    const player = await signIn('player')
    const other = await signIn('other')
    const path = await create(host)
    await player.post(`${path}/join`).expect(200)
    await other.post(`${path}/join`).expect(200)
    await host.patch(path).send({ playerLimit: 2 })
      .expect(409, { error: 'Player limit is below the current player count' })
    const squad = await host.get(path).expect(200)
    expect(squad.body.squad.playerLimit).to.equal(3)
  })

  it('gives the last spot to only one of two simultaneous join requests', async () => {
    const host = await signIn('host')
    const player = await signIn('player')
    const other = await signIn('other')
    const path = await create(host, { ...squadInput(), playerLimit: 2 })

    const results = await Promise.all([player.post(`${path}/join`), other.post(`${path}/join`)])
    expect(results.map(({ status }) => status).sort()).to.deep.equal([200, 409])
    expect(results.find(({ status }) => status === 409)?.body).to.deep.equal({ error: 'The squad is full' })
    const detail = await host.get(path).expect(200)
    expect(detail.body.squad.playerIds).to.have.length(2)
  })

  it('rejects overlaps on join and create and frees the time when the host cancels', async () => {
    const host = await signIn('host')
    const player = await signIn('player')
    const other = await signIn('other')
    const first = await create(host)
    const second = await create(other)
    await player.post(`${first}/join`).expect(200)

    const conflict = { error: 'A player is already in an overlapping squad' }
    await player.post(`${second}/join`).expect(409, conflict)
    await player.post('/squads').send(squadInput()).expect(409, conflict)
    await host.post(`${second}/join`).expect(409, conflict)

    const cancelled = await host.post(`${first}/cancel`).expect(200)
    expect(cancelled.body.squad).to.deep.include({ status: 'cancelled', playerIds: [1, 2] })
    await other.post(`${first}/join`).expect(409, { error: 'The squad was cancelled' })
    await player.post(`${second}/join`).expect(200)
  })

  it('checks all players when changing times and allows back-to-back squads', async () => {
    const host = await signIn('host')
    const player = await signIn('player')
    const other = await signIn('other')
    const first = await create(host)
    const second = await create(other, { ...squadInput(), ...schedule(30, 32) })
    await player.post(`${first}/join`).expect(200)
    await player.post(`${second}/join`).expect(200)

    await other.patch(second).send(schedule(25, 27))
      .expect(409, { error: 'A player is already in an overlapping squad' })
    const updated = await other.patch(second).send(schedule(26, 28)).expect(200)
    expect(updated.body.squad).to.include(schedule(26, 28))
  })

  it('rejects joining a squad that already started', async () => {
    const player = await signIn('player')
    const [squad] = db.insert(squads).values({
      gameId: 10,
      hostId: 1,
      title: 'Ongoing game',
      startsAt: new Date(now - hour),
      endsAt: new Date(now + hour),
      playerLimit: 3,
    }).returning({ id: squads.id }).all()

    const detail = await player.get(`/squads/${squad.id}`).expect(200)
    expect(detail.body.squad.playerIds).to.deep.equal([1])
    await player.post(`/squads/${squad.id}/join`).expect(409, { error: 'The squad has already started' })
  })
})
