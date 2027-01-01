import { useState, type FormEvent } from 'react'
import {
  signInWithEmailPassword,
  signUpWithEmailPassword,
} from '../services/authService'

type AuthMode = 'login' | 'register'

// Standalone login/register form. It calls authService directly: on success
// it does nothing more, because onAuthStateChanged in App updates the auth
// state and this component unmounts by itself.
export default function AuthForm() {
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const isRegister = mode === 'register'

  // Switch mode and clear transient state (error and confirmation field).
  function toggleMode() {
    setMode(isRegister ? 'login' : 'register')
    setError(null)
    setPasswordConfirm('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    // Local validation before calling Firebase: a confirmation mismatch
    // never reaches the service.
    if (isRegister && password !== passwordConfirm) {
      setError('Las contraseñas no coinciden.')
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      const credentials = { email, password }
      const result = isRegister
        ? await signUpWithEmailPassword(credentials)
        : await signInWithEmailPassword(credentials)
      if (!result.ok) setError(result.message)
      // On success there is nothing to do: App reacts to onAuthStateChanged
      // and this component unmounts on its own.
    } finally {
      setSubmitting(false)
    }
  }

  // Compose the password aria-describedby: minimum-length help (register only)
  // plus the shared error alert when present.
  const passwordDescribedBy: string[] = []
  if (isRegister) passwordDescribedBy.push('auth-password-help')
  if (error !== null) passwordDescribedBy.push('auth-error')

  return (
    <div className="card shadow-sm">
      <div className="card-body p-4">
        <h2 className="card-title h4 mb-3 text-center">
          {isRegister ? 'Crear cuenta' : 'Iniciar sesión'}
        </h2>

        {error !== null && (
          <div
            id="auth-error"
            className="alert alert-danger py-2"
            role="alert"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="mb-3">
            <label htmlFor="auth-email" className="form-label">
              Correo electrónico
            </label>
            <input
              id="auth-email"
              type="email"
              className="form-control"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoComplete="email"
              aria-describedby={error !== null ? 'auth-error' : undefined}
            />
          </div>

          <div className="mb-3">
            <label htmlFor="auth-password" className="form-label">
              Contraseña
            </label>
            <input
              id="auth-password"
              type="password"
              className="form-control"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={6}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              aria-describedby={
                passwordDescribedBy.length > 0
                  ? passwordDescribedBy.join(' ')
                  : undefined
              }
            />
            {isRegister && (
              <div id="auth-password-help" className="form-text">
                La contraseña debe tener al menos 6 caracteres.
              </div>
            )}
          </div>

          {isRegister && (
            <div className="mb-3">
              <label htmlFor="auth-password-confirm" className="form-label">
                Repite la contraseña
              </label>
              <input
                id="auth-password-confirm"
                type="password"
                className="form-control"
                value={passwordConfirm}
                onChange={(event) => setPasswordConfirm(event.target.value)}
                required
                minLength={6}
                autoComplete="new-password"
                aria-describedby={error !== null ? 'auth-error' : undefined}
              />
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary w-100"
            disabled={submitting}
          >
            {submitting && (
              <span
                className="spinner-border spinner-border-sm me-2"
                aria-hidden="true"
              />
            )}
            {submitting
              ? isRegister
                ? 'Creando cuenta…'
                : 'Entrando…'
              : isRegister
                ? 'Crear cuenta'
                : 'Iniciar sesión'}
          </button>
        </form>

        <p className="text-center mb-0 mt-3">
          <button
            type="button"
            className="btn btn-link p-0"
            onClick={toggleMode}
            disabled={submitting}
          >
            {isRegister
              ? '¿Ya tienes cuenta? Inicia sesión'
              : '¿No tienes cuenta? Regístrate'}
          </button>
        </p>
      </div>
    </div>
  )
}