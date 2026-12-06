import { Router, type Response } from 'express'
import { z } from 'zod'
import { requireUser, type AuthenticatedLocals } from '../auth/user.js'
import { browseSquads } from '../browse.js'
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

type SquadResponse = Response<unknown, AuthenticatedLocals>

function parse<T>(schema: z.ZodType<T>, value: unknown, message: string) {
  const result = schema.safeParse(value)
  if (!result.success) throw new HttpError(400, message)
  return result.data
}

export function createSquadRouter(db: ReturnType<typeof openDatabase>) {
  const router = Router()
  const service = createSquadService(db)

  router.use(requireUser(db))

  router.get('/', (request, response) => {
    response.json(browseSquads(db, request.query))
  })

  router.post('/', (request, response: SquadResponse) => {
    const input = parse(createInput, request.body, 'Invalid squad data')
    const squad = service.create(response.locals.user.id, input)
    response.status(201).json({ squad })
  })

  router.get('/mine', (_request, response: SquadResponse) => {
    response.json({ squads: service.listMine(response.locals.user.id) })
  })

  router.get('/all', (request, response: SquadResponse) => {
    if (response.locals.user.role !== 'admin') throw new HttpError(403, 'Only admins can list all squads')
    response.json(browseSquads(db, request.query, 'all'))
  })

  router.get('/:id', (request, response) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    response.json({ squad: service.get(id) })
  })

  router.patch('/:id', (request, response: SquadResponse) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    const input = parse(updateInput, request.body, 'Invalid squad data')
    response.json({ squad: service.update(id, response.locals.user.id, input) })
  })

  router.delete('/:id', (request, response: SquadResponse) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    service.remove(id, response.locals.user.role)
    response.status(204).end()
  })

  router.post('/:id/cancel', (request, response: SquadResponse) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    response.json({ squad: service.cancel(id, response.locals.user.id) })
  })

  router.post('/:id/join', (request, response: SquadResponse) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    response.json({ squad: service.join(id, response.locals.user.id) })
  })

  router.post('/:id/leave', (request, response: SquadResponse) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    response.json({ squad: service.leave(id, response.locals.user.id) })
  })

  router.delete('/:id/players/:playerId', (request, response: SquadResponse) => {
    const id = parse(pathId, request.params.id, 'Invalid squad ID')
    const playerId = parse(pathId, request.params.playerId, 'Invalid player ID')
    response.json({ squad: service.removePlayer(id, response.locals.user.id, playerId) })
  })

  return router
}
