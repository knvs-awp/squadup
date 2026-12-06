import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm, type SubmitErrorHandler } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { api } from '../api'
import { useAuth } from '../auth'
import { squadState, squadUnavailable, useSquad, type Game, type SquadDetail } from './data'
import { GamePicker } from './GamePicker'
import { QueryFeedback } from './Shared'

const squadInput = z.object({
  title: z.string().trim().min(1, 'Enter a squad name.').max(100, 'Use 100 characters or fewer.'),
  gameId: z.number().int().positive('Choose a game.'),
  startsAt: z.string().refine(value => Date.parse(value) > Date.now(), 'Choose a start time in the future.'),
  endsAt: z.string().refine(value => !Number.isNaN(Date.parse(value)), 'Choose an end time.'),
  playerLimit: z.number().int().min(2, 'Choose at least two players.').max(10, 'Choose up to ten players.'),
}).refine(values => Date.parse(values.endsAt) > Date.parse(values.startsAt), {
  path: ['endsAt'],
  message: 'End time must be after start time.',
})

type Fields = z.infer<typeof squadInput>
const fieldOrder = ['title', 'gameId', 'startsAt', 'endsAt', 'playerLimit'] as const

function forDateInput(value: string) {
  const date = new Date(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export function SquadForm({ squad }: { squad?: SquadDetail }) {
  const [game, setGame] = useState<Game | null>(squad?.game ?? null)
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const cancelPath = squad ? '/squads/' + squad.id : '/'
  const { control, register, handleSubmit, setError, setFocus, formState } = useForm<Fields>({
    resolver: zodResolver(squadInput),
    shouldFocusError: false,
    defaultValues: {
      title: squad?.title ?? '',
      gameId: squad?.gameId ?? 0,
      startsAt: squad ? forDateInput(squad.startsAt) : '',
      endsAt: squad ? forDateInput(squad.endsAt) : '',
      playerLimit: squad?.playerLimit ?? 4,
    },
  })
  const { errors, isSubmitting, dirtyFields } = formState

  const focusInvalidField: SubmitErrorHandler<Fields> = (errors) => {
    const field = fieldOrder.find((name) => errors[name])
    if (field) setFocus(field)
  }

  async function submit(input: Fields) {
    const payload = {
      ...input,
      startsAt: squad && !dirtyFields.startsAt ? squad.startsAt : new Date(input.startsAt).toISOString(),
      endsAt: squad && !dirtyFields.endsAt ? squad.endsAt : new Date(input.endsAt).toISOString(),
    }
    try {
      const { squad: saved } = await api<{ squad: { id: number } }>(squad ? cancelPath : '/squads', {
        method: squad ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      await queryClient.invalidateQueries({ queryKey: ['squads', user?.id] })
      void navigate('/squads/' + saved.id, {
        replace: true,
        state: { notice: squad ? 'Changes saved.' : 'Squad created.' },
      })
    } catch (error) {
      setError('root', { message: error instanceof Error ? error.message : 'Could not save the squad.' })
    }
  }

  return (
    <div className="squad-form-page">
      <Link className="back-link" to={cancelPath}>{squad ? 'Squad details' : 'Browse squads'}</Link>
      <section className="surface squad-form-surface">
        <h1>{squad ? 'Edit squad' : 'Create squad'}</h1>
        <form className="squad-form" onSubmit={handleSubmit(submit, focusInvalidField)} noValidate>
          <Controller name="title" control={control} render={({ field, fieldState }) => (
            <TextInput {...field} label="Squad name" width="100%" size="lg" isRequired
              status={fieldState.error && { type: 'error', message: fieldState.error.message }} />
          )} />
          <fieldset className="game-field">
            <legend>Game</legend>
            <Controller name="gameId" control={control} render={({ field }) => (
              <GamePicker value={game} triggerRef={field.ref} errorId={errors.gameId ? 'game-error' : undefined}
                onChange={(selected) => {
                  setGame(selected)
                  field.onChange(selected?.id ?? 0)
                }} />
            )} />
            {errors.gameId && <p className="form-error" id="game-error" role="alert">{errors.gameId.message}</p>}
          </fieldset>
          <p id="schedule-timezone" className="field-hint">Times use your device's time zone.</p>
          <div className="form-dates" role="group" aria-label="Schedule" aria-describedby="schedule-timezone">
            <div className="form-field">
              <label htmlFor="squad-start">Starts</label>
              <input id="squad-start" type="datetime-local" required aria-invalid={Boolean(errors.startsAt)}
                aria-describedby={errors.startsAt ? 'start-error' : undefined} {...register('startsAt')} />
              {errors.startsAt && <small className="form-error" id="start-error">{errors.startsAt.message}</small>}
            </div>
            <div className="form-field">
              <label htmlFor="squad-end">Ends</label>
              <input id="squad-end" type="datetime-local" required aria-invalid={Boolean(errors.endsAt)}
                aria-describedby={errors.endsAt ? 'end-error' : undefined} {...register('endsAt')} />
              {errors.endsAt && <small className="form-error" id="end-error">{errors.endsAt.message}</small>}
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="squad-limit">Player limit (including host)</label>
            <input id="squad-limit" type="number" min="2" max="10" step="1" required aria-invalid={Boolean(errors.playerLimit)}
              aria-describedby={errors.playerLimit ? 'limit-error' : undefined} {...register('playerLimit', { valueAsNumber: true })} />
            {errors.playerLimit && <small className="form-error" id="limit-error">{errors.playerLimit.message}</small>}
          </div>
          {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
          <div className="squad-actions">
            <Button type="submit" label={squad ? 'Save changes' : 'Create squad'} variant="primary"
              isDisabled={isSubmitting} isLoading={isSubmitting} />
            <Link to={cancelPath}>Cancel</Link>
            <span role="status">{isSubmitting ? 'Saving squad...' : ''}</span>
          </div>
        </form>
      </section>
    </div>
  )
}

export function EditSquadPage() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const query = useSquad(id)
  const squad = query.data?.squad
  const unavailable = squadUnavailable(query.error)
  const detailsPath = `/squads/${encodeURIComponent(id)}`

  if (!squad || unavailable) {
    return <div className="squad-form-page">
      <h1>Edit squad</h1>
      <QueryFeedback query={query} loading="Loading squad..." failure="Could not load squad." canRetry={!unavailable} />
      <Link className="back-link" to="/">Browse squads</Link>
    </div>
  }
  const state = squadState(squad)
  const isHost = squad.hostId === user?.id
  if (!isHost || (state !== 'Open' && state !== 'Full')) {
    const reason = !isHost ? 'Only the host can edit this squad.'
      : state === 'Cancelled' ? 'This squad was cancelled.' : 'This squad has already started.'
    return <div className="surface panel-message">
      <h1>Edit squad</h1>
      <p>{reason}</p>
      <Link className="back-link" to={detailsPath}>Squad details</Link>
    </div>
  }
  return <>
    <QueryFeedback query={query} loading="Loading squad..." failure="Could not refresh squad details." />
    <SquadForm key={id} squad={squad} />
  </>
}
