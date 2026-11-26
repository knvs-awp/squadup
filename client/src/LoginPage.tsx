import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { useAuth, type Credentials } from './auth'

const loginInput = z.object({
  username: z.string().trim().min(1, 'Enter your username.').max(100, 'Use 100 characters or fewer.'),
  password: z.string().min(1, 'Enter your password.').refine(
    (value) => new TextEncoder().encode(value).length <= 72,
    'Use a password of 72 bytes or fewer.',
  ),
})

export function LoginPage() {
  const { signIn } = useAuth()
  const { control, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<Credentials>({
    resolver: zodResolver(loginInput),
    defaultValues: { username: '', password: '' },
  })

  async function submit(credentials: Credentials) {
    try {
      await signIn(credentials)
    } catch (error) {
      setError('root', { message: error instanceof Error ? error.message : 'Sign-in failed. Try again.' })
    }
  }

  return (
    <main className="login">
      <div className="login-brand">
        <div className="wordmark"><span className="brand-mark" aria-hidden="true" />SquadUp</div>
        <p className="brand-message">Find players<br />for game night<span>.</span></p>
        <div className="brand-pattern" aria-hidden="true" />
      </div>
      <section className="login-panel" aria-labelledby="login-heading">
        <div className="login-content">
          <h1 id="login-heading">Sign in</h1>
          <form className="login-form" onSubmit={handleSubmit(submit)} noValidate>
            <Controller
              name="username"
              control={control}
              render={({ field, fieldState }) => (
                <TextInput
                  {...field}
                  label="Username"
                  autoComplete="username"
                  width="100%"
                  size="lg"
                  isRequired
                  status={fieldState.error && { type: 'error', message: fieldState.error.message }}
                />
              )}
            />
            <Controller
              name="password"
              control={control}
              render={({ field, fieldState }) => (
                <TextInput
                  {...field}
                  label="Password"
                  type="password"
                  autoComplete="current-password"
                  width="100%"
                  size="lg"
                  isRequired
                  status={fieldState.error && { type: 'error', message: fieldState.error.message }}
                />
              )}
            />
            {errors.root?.message && <p className="form-error" role="alert">{errors.root.message}</p>}
            <Button
              type="submit"
              variant="primary"
              label={isSubmitting ? 'Signing in' : 'Sign in'}
              width="100%"
              size="lg"
              isLoading={isSubmitting}
              isDisabled={isSubmitting}
            />
          </form>
        </div>
      </section>
    </main>
  )
}
