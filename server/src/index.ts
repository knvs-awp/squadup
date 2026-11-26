import './env.js'
import { createApp } from './app.js'
import { openDatabase } from './db/connection.js'

const port = Number(process.env.PORT ?? '3000')

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer from 1 to 65535')
}

const sessionSecret = process.env.SESSION_SECRET?.trim()
if (!sessionSecret || Buffer.byteLength(sessionSecret, 'utf8') < 32) {
  throw new Error('SESSION_SECRET must be at least 32 bytes. See the README for local setup.')
}

const app = createApp({
  db: openDatabase(),
  sessionSecret,
  secureCookies: process.env.NODE_ENV === 'production',
})

app.listen(port).once('listening', () => {
  console.log(`SquadUp API listening at http://localhost:${port}`)
})
