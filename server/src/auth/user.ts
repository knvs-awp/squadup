import { eq } from 'drizzle-orm'
import type { openDatabase } from '../db/connection.js'
import { users } from '../db/schema.js'

export const publicUserFields = { id: users.id, username: users.username, role: users.role }

export function findCurrentUser(db: ReturnType<typeof openDatabase>, userId: number | undefined) {
  if (userId === undefined) return undefined

  return db.select(publicUserFields).from(users).where(eq(users.id, userId)).get()
}
