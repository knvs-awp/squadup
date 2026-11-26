import { STATUS_CODES } from 'node:http'
import express, { type ErrorRequestHandler } from 'express'
import session from 'express-session'
import helmet from 'helmet'
import { createAuthRouter } from './auth/router.js'
import { requireUser } from './auth/user.js'
import { browseGameFilters, browseGames } from './browse.js'
import { sessionCookieName, sessionLifetime, SqliteSessionStore } from './auth/session.js'
import type { openDatabase } from './db/connection.js'
import { HttpError } from './http-error.js'
import { createSquadRouter } from './squads/router.js'

const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error)
    return
  }

  const status = error instanceof Error && 'status' in error ? error.status : undefined
  const statusCode = typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 600
    ? status
    : 500

  if (statusCode >= 500) {
    console.error(error)
  }

  const message = error instanceof HttpError && statusCode < 500
    ? error.message
    : STATUS_CODES[statusCode] ?? 'Request failed'
  response.status(statusCode).json({ error: message })
}

interface AppOptions {
  db: ReturnType<typeof openDatabase>
  sessionSecret: string
  secureCookies?: boolean
}

export function createApp({ db, sessionSecret, secureCookies = false }: AppOptions) {
  const app = express()
  const cookie = { httpOnly: true, sameSite: 'lax' as const, secure: secureCookies, path: '/' }

  app.use(helmet())
  app.use(express.json())

  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' })
  })

  app.use(session({
    name: sessionCookieName,
    secret: sessionSecret,
    store: new SqliteSessionStore(db),
    resave: false,
    saveUninitialized: false,
    cookie: { ...cookie, maxAge: sessionLifetime },
  }))
  app.use('/auth', createAuthRouter(db, cookie))
  app.get('/games', requireUser(db), (request, response) => {
    response.json(browseGames(db, request.query))
  })
  app.get('/games/filters', requireUser(db), (_request, response) => {
    response.json(browseGameFilters(db))
  })
  app.use('/squads', createSquadRouter(db))

  app.use((_request, _response, next) => {
    next(Object.assign(new Error('Not Found'), { status: 404 }))
  })
  app.use(handleError)

  return app
}
