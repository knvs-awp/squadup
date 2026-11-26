import { and, eq, gt, lte } from 'drizzle-orm'
import session, { type SessionData } from 'express-session'
import type { openDatabase } from '../db/connection.js'
import { sessions } from '../db/schema.js'

declare module 'express-session' {
  interface SessionData {
    userId?: number
  }
}

export const sessionCookieName = 'squadup.sid'
export const sessionLifetime = 24 * 60 * 60 * 1000

function complete<T>(operation: () => T, callback?: (error?: unknown, result?: T) => void) {
  let result: T

  try {
    result = operation()
  } catch (error) {
    if (!callback) throw error
    callback(error)
    return
  }

  callback?.(undefined, result)
}

export class SqliteSessionStore extends session.Store {
  constructor(private readonly db: ReturnType<typeof openDatabase>) {
    super()
  }

  get(id: string, callback: (error?: unknown, data?: SessionData) => void) {
    complete<SessionData | undefined>(() => this.db.select({ data: sessions.data }).from(sessions)
      .where(and(eq(sessions.id, id), gt(sessions.expiresAt, Date.now()))).get()?.data, callback)
  }

  set(id: string, data: SessionData, callback?: (error?: unknown) => void) {
    complete(() => {
      const now = Date.now()
      const expiresAt = data.cookie.expires?.getTime() ?? now + sessionLifetime

      this.db.transaction((tx) => {
        tx.delete(sessions).where(lte(sessions.expiresAt, now)).run()
        tx.insert(sessions).values({ id, data, expiresAt })
          .onConflictDoUpdate({ target: sessions.id, set: { data, expiresAt } }).run()
      })
    }, callback)
  }

  destroy(id: string, callback?: (error?: unknown) => void) {
    complete(() => {
      this.db.delete(sessions).where(eq(sessions.id, id)).run()
    }, callback)
  }
}
