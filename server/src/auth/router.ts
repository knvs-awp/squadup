import { promisify } from 'node:util'
import { compare, hashSync } from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { Router, type CookieOptions } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import type { openDatabase } from '../db/connection.js'
import { users } from '../db/schema.js'
import { sessionCookieName } from './session.js'

const loginInput = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(72).refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
})
const publicUserFields = { id: users.id, username: users.username, role: users.role }
const dummyHash = hashSync('unused-login-password', 10)

export function createAuthRouter(db: ReturnType<typeof openDatabase>, cookie: CookieOptions) {
  const router = Router()
  const limitLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too Many Requests' },
  })

  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store')
    next()
  })

  router.post('/login', limitLogin, async (request, response) => {
    const input = loginInput.safeParse(request.body)
    if (!input.success) {
      response.status(400).json({ error: 'Invalid login data' })
      return
    }

    const account = db.select({ ...publicUserFields, passwordHash: users.passwordHash }).from(users)
      .where(eq(users.username, input.data.username)).get()
    const passwordMatches = await compare(input.data.password, account?.passwordHash ?? dummyHash)
    if (!account || !passwordMatches) {
      response.status(401).json({ error: 'Invalid username or password' })
      return
    }

    const { id, username, role } = account
    await promisify(request.session.regenerate.bind(request.session))()
    request.session.userId = id
    await promisify(request.session.save.bind(request.session))()
    response.json({ user: { id, username, role } })
  })

  router.get('/me', (request, response) => {
    const { userId } = request.session
    const user = userId === undefined ? undefined : db.select(publicUserFields).from(users)
      .where(eq(users.id, userId)).get()

    if (!user) {
      response.status(401).json({ error: 'Unauthorized' })
      return
    }

    response.json({ user })
  })

  router.post('/logout', async (request, response) => {
    if (request.session.userId !== undefined) {
      await promisify(request.session.destroy.bind(request.session))()
      response.clearCookie(sessionCookieName, cookie)
    }

    response.status(204).end()
  })

  return router
}
