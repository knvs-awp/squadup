import { hashSync } from 'bcryptjs'
import { expect } from 'chai'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { afterEach, beforeEach, describe, it } from 'mocha'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { openDatabase } from '../src/db/connection.js'
import { sessions, users } from '../src/db/schema.js'

const credentials = { username: 'test-player', password: 'test-password' }
const passwordHash = hashSync(credentials.password, 10)
const sessionSecret = 'test-secret-for-the-squadup-auth-suite'

describe('authentication', () => {
  let db: ReturnType<typeof openDatabase>
  let app: ReturnType<typeof createApp>

  beforeEach(() => {
    db = openDatabase(':memory:')
    migrate(db, { migrationsFolder: './drizzle' })
    db.insert(users).values({ id: 1, username: credentials.username, passwordHash }).run()
    app = createApp({ db, sessionSecret })
  })

  afterEach(() => {
    db.$client.close()
  })

  it('returns the public account and stores a session on login', async () => {
    const agent = request.agent(app)
    const expected = { user: { id: 1, username: credentials.username, role: 'player' } }
    const login = await agent.post('/auth/login').send(credentials).expect(200, expected)

    expect(login.get('Set-Cookie')?.[0]).to.include('HttpOnly').and.include('SameSite=Lax')
    expect(db.select().from(sessions).all()).to.have.length(1)
    await agent.get('/auth/me').expect(200, expected).expect('Cache-Control', 'no-store')
  })

  it('returns 400 for invalid login input', async () => {
    await request(app).post('/auth/login').send({ username: credentials.username })
      .expect(400, { error: 'Invalid login data' })
  })

  it('returns 401 for incorrect credentials', async () => {
    const body = { error: 'Invalid username or password' }
    await request(app).post('/auth/login').send({ ...credentials, password: 'wrong' }).expect(401, body)
    await request(app).post('/auth/login').send({ ...credentials, username: 'unknown' }).expect(401, body)
    expect(db.select().from(sessions).all()).to.be.empty
  })

  it('returns 401 without a session', async () => {
    const response = await request(app).get('/auth/me').expect(401, { error: 'Unauthorized' })
    expect(response.get('Set-Cookie')).to.be.undefined
  })

  it('clears the browser cookie and deletes the stored session on logout', async () => {
    const agent = request.agent(app)
    const login = await agent.post('/auth/login').send(credentials).expect(200)
    const cookie = login.get('Set-Cookie')![0].split(';')[0]

    const logout = await agent.post('/auth/logout').expect(204)
    expect(logout.get('Set-Cookie')?.[0]).to.match(/^squadup\.sid=;/)
    expect(db.select().from(sessions).all()).to.be.empty
    await request(app).get('/auth/me').set('Cookie', cookie).expect(401)
  })

  it('returns 401 for an expired session', async () => {
    const agent = request.agent(app)
    await agent.post('/auth/login').send(credentials).expect(200)
    db.update(sessions).set({ expiresAt: Date.now() - 1 }).run()
    await agent.get('/auth/me').expect(401, { error: 'Unauthorized' })
  })

  it('loads a stored session in another Express app', async () => {
    const login = await request(app).post('/auth/login').send(credentials).expect(200)
    const cookie = login.get('Set-Cookie')![0].split(';')[0]
    const restarted = createApp({ db, sessionSecret })
    await request(restarted).get('/auth/me').set('Cookie', cookie).expect(200)
  })

  it('limits repeated login requests', async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await request(app).post('/auth/login').send({}).expect(400)
    }

    await request(app).post('/auth/login').send({}).expect(429, { error: 'Too Many Requests' })
  })
})
