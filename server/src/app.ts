import { STATUS_CODES } from 'node:http'
import express, { type ErrorRequestHandler } from 'express'

export const app = express()

app.use(express.json())

app.get('/health', (_request, response) => {
  response.json({ status: 'ok' })
})

app.use((_request, _response, next) => {
  next(Object.assign(new Error('Not Found'), { status: 404 }))
})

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

  response.status(statusCode).json({ error: STATUS_CODES[statusCode] ?? 'Request failed' })
}

app.use(handleError)
