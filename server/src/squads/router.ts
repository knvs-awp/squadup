import { Router, type Response } from 'express'
import { z } from 'zod'
import { findCurrentUser } from '../auth/user.js'
import type { openDatabase } from '../db/connection.js'
import { HttpError } from '../http-error.js'
import { createSquadService } from './service.js'

const positiveId = z.int().positive()
const pathId = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(positiveId)
const timestamp = z.iso.datetime({ offset: true }).transform((value) => new Date(value)).pipe(z.date())
const createInput = z.strictObject({
  gameId: positiveId,
  title: z.string().trim().min(1).max(100),
  startsAt: timestamp,
  endsAt: timestamp,
  playerLimit: z.int().min(2).max(10),
})
const updateInput = createInput.partial().refine((value) => Object.keys(value).length > 0)

type SquadResponse = Response<unknown, { userId: number }>

function parse<T>(schema: z.ZodType<T>, value: unknown, message: string) {
  const result = schema.safeParse(value)
  if (!result.success) throw new HttpError(400, message)
  return result.data
}

export function createSquadRouter(db: ReturnType<typeof openDatabase>) {
  const router = Router()
  const service = createSquadService(db)

  router.use((request, response: SquadResponse, next) => {
    response.set('Cache-Control', 'no-store')
    const user = findCurrentUser(db, request.session.userId)
    if (!user) throw new HttpError(401, 'Unauthorized')
    response.locals.userId = user.id
    next()
  })

  router.post('/', (request, response: SquadResponse) => {
    const input = parse(createInput, request.body, 'Invalid squad data')
    const squad = service.create(response.locals.userId, input)
    response.status(201).json({ squad })
  })

  router.get('/mine', (_request, response: SquadResponse) => {
    response.json({ squads: service.listMine(response.locals.userId) })
  })

  router.get('/:id', (request, response) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    response.json({ squad: service.get(id) })
  })

  router.patch('/:id', (request, response: SquadResponse) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    const input = parse(updateInput, request.body, 'Invalid squad data')
    response.json({ squad: service.update(id, response.locals.userId, input) })
  })

  router.post('/:id/cancel', (request, response: SquadResponse) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    response.json({ squad: service.cancel(id, response.locals.userId) })
  })

  router.post('/:id/join', (request, response: SquadResponse) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    response.json({ squad: service.join(id, response.locals.userId) })
  })

  router.post('/:id/leave', (request, response: SquadResponse) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    response.json({ squad: service.leave(id, response.locals.userId) })
  })

  router.delete('/:id/players/:playerId', (request, response: SquadResponse) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    const playerId = parse(pathId, request.params.playerId, 'Invalid player ID')
    response.json({ squad: service.removePlayer(id, response.locals.userId, playerId) })
  })

  return router
}
