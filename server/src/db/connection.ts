import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'

export function openDatabase(path = process.env.DATABASE_PATH?.trim() || 'squadup.sqlite') {
  const sqlite = new Database(path)
  sqlite.pragma('foreign_keys = ON')
  return drizzle(sqlite)
}
