import { sql } from 'drizzle-orm'
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { SessionData } from 'express-session'

export const users = sqliteTable('users', {
  id: integer('id').primaryKey(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['player', 'admin'] }).notNull().default('player'),
}, (table) => [
  check('users_role_check', sql`${table.role} in ('player', 'admin')`),
])

export const games = sqliteTable('games', {
  id: integer('id').primaryKey(),
  title: text('title').notNull(),
  thumbnailUrl: text('thumbnail_url').notNull(),
  genre: text('genre').notNull(),
  platform: text('platform').notNull(),
})

export const squads = sqliteTable('squads', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gameId: integer('game_id').notNull().references(() => games.id),
  hostId: integer('host_id').notNull().references(() => users.id),
  title: text('title').notNull(),
  startsAt: integer('starts_at', { mode: 'timestamp_ms' }).notNull(),
  endsAt: integer('ends_at', { mode: 'timestamp_ms' }).notNull(),
  playerLimit: integer('player_limit').notNull(),
  status: text('status', { enum: ['active', 'cancelled'] }).notNull().default('active'),
  joinedPlayerIds: text('joined_player_ids', { mode: 'json' }).$type<number[]>().notNull().default(sql`'[]'`),
}, (table) => [
  check('squads_player_limit_check', sql`typeof(${table.playerLimit}) = 'integer' and ${table.playerLimit} between 2 and 10`),
  check('squads_status_check', sql`${table.status} in ('active', 'cancelled')`),
  check('squads_time_check', sql`${table.endsAt} > ${table.startsAt}`),
])

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  data: text('data', { mode: 'json' }).$type<SessionData>().notNull(),
  expiresAt: integer('expires_at').notNull(),
}, (table) => [
  index('sessions_expires_at_index').on(table.expiresAt),
])
