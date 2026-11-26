export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, options)
  } catch (error) {
    if (options?.signal?.aborted) throw error
    throw new Error('Could not reach SquadUp. Try again.')
  }

  if (response.status === 204) return undefined as T

  const json = response.headers.get('content-type')?.includes('application/json')
  const body = json ? await response.json() : undefined

  if (!response.ok) {
    const message = response.status < 500 && typeof body?.error === 'string'
      ? body.error
      : 'SquadUp could not complete the request. Try again.'
    throw new ApiError(response.status, message)
  }
  if (!json) throw new Error('SquadUp returned an unexpected response. Try again.')

  return body
}
