import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { api } from '../api'
import { useAuth } from '../auth'
import { useSquad, type Game, type SquadDetail } from './data'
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
  const { control, register, setValue, handleSubmit, setError, formState: { errors, isSubmitting, dirtyFields } } = useForm<Fields>({
    resolver: zodResolver(squadInput),
    defaultValues: {
      title: squad?.title ?? '',
      gameId: squad?.gameId ?? 0,
      startsAt: squad ? forDateInput(squad.startsAt) : '',
      endsAt: squad ? forDateInput(squad.endsAt) : '',
      playerLimit: squad?.playerLimit ?? 4,
    },
  })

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
      void navigate('/squads/' + saved.id, { replace: true })
    } catch (error) {
      setError('root', { message: error instanceof Error ? error.message : 'Could not save the squad.' })
    }
  }

  return (
    <div className="squad-form-page">
      <Link className="back-link" to={cancelPath}>{squad ? 'Squad details' : 'Browse squads'}</Link>
      <section className="surface squad-form-surface">
        <h1>{squad ? 'Edit squad' : 'Create squad'}</h1>
        <form className="squad-form" onSubmit={handleSubmit(submit)} noValidate>
          <Controller name="title" control={control} render={({ field, fieldState }) => (
            <TextInput {...field} label="Squad name" width="100%" size="lg" isRequired
              status={fieldState.error && { type: 'error', message: fieldState.error.message }} />
          )} />
          <fieldset className="game-field" aria-describedby={errors.gameId ? 'game-error' : undefined}>
            <legend>Game</legend>
            <GamePicker value={game} onChange={(selected) => {
              setGame(selected)
              setValue('gameId', selected?.id ?? 0, { shouldDirty: true, shouldValidate: true })
            }} />
            {errors.gameId && <p className="form-error" id="game-error" role="alert">{errors.gameId.message}</p>}
          </fieldset>
          <div className="form-dates">
            <label>Starts
              <input type="datetime-local" required aria-invalid={Boolean(errors.startsAt)}
                aria-describedby={errors.startsAt ? 'start-error' : undefined} {...register('startsAt')} />
              {errors.startsAt && <small className="form-error" id="start-error">{errors.startsAt.message}</small>}
            </label>
            <label>Ends
              <input type="datetime-local" required aria-invalid={Boolean(errors.endsAt)}
                aria-describedby={errors.endsAt ? 'end-error' : undefined} {...register('endsAt')} />
              {errors.endsAt && <small className="form-error" id="end-error">{errors.endsAt.message}</small>}
            </label>
          </div>
          <label>Player limit (including host)
            <input type="number" min="2" max="10" step="1" required aria-invalid={Boolean(errors.playerLimit)}
              aria-describedby={errors.playerLimit ? 'limit-error' : undefined} {...register('playerLimit', { valueAsNumber: true })} />
            {errors.playerLimit && <small className="form-error" id="limit-error">{errors.playerLimit.message}</small>}
          </label>
          {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
          <div className="squad-actions">
            <Button type="submit" label={squad ? 'Save changes' : 'Create squad'} variant="primary"
              isDisabled={isSubmitting} isLoading={isSubmitting} />
            <Link to={cancelPath}>Cancel</Link>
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

  if (!squad) {
    return <QueryFeedback pending={query.isPending} error={query.error} retry={() => void query.refetch()} />
  }
  if (squad.hostId !== user?.id || squad.status === 'cancelled') {
    return <div className="surface panel-message"><p>This squad cannot be edited.</p><Link to={'/squads/' + id}>Squad details</Link></div>
  }
  return <SquadForm key={id} squad={squad} />
}
