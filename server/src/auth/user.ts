import { eq } from 'drizzle-orm'
import type { RequestHandler } from 'express'
import { HttpError } from '../http-error.js'
import type { openDatabase } from '../db/connection.js'
import { users } from '../db/schema.js'

export const publicUserFields = { id: users.id, username: users.username, role: users.role }

export function findCurrentUser(db: ReturnType<typeof openDatabase>, userId: number | undefined) {
  if (userId === undefined) return undefined

  return db.select(publicUserFields).from(users).where(eq(users.id, userId)).get()
}

export type AuthenticatedLocals = { user: NonNullable<ReturnType<typeof findCurrentUser>> }

export function requireUser(db: ReturnType<typeof openDatabase>): RequestHandler {
  return (request, response, next) => {
    response.set('Cache-Control', 'no-store')
    const user = findCurrentUser(db, request.session.userId)
    if (!user) throw new HttpError(401, 'Unauthorized')
    response.locals.user = user
    next()
  }
}
