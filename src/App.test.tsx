import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  signOutUser: vi.fn(),
  signIn: vi.fn(),
  signUp: vi.fn(),
}))

vi.mock('./hooks/useAuth', () => ({
  useAuth: mocks.useAuth,
}))

// Se mockea el servicio completo: cubre tanto el import de App (signOutUser)
// como el de AuthForm (signIn/signUp), evitando inicializar Firebase real.
vi.mock('./services/authService', () => ({
  signOutUser: mocks.signOutUser,
  signInWithEmailPassword: mocks.signIn,
  signUpWithEmailPassword: mocks.signUp,
}))

import App from './App'

function mockNoSession() {
  mocks.useAuth.mockReturnValue({
    user: null,
    loading: false,
    error: null,
    isAuthenticated: false,
  })
}

function mockSession(email: string | null = 'lector@test.com') {
  mocks.useAuth.mockReturnValue({
    user: { uid: 'uid-1', email },
    loading: false,
    error: null,
    isAuthenticated: true,
  })
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('App — sin sesión', () => {
  it('muestra el formulario de autenticación', () => {
    mockNoSession()
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeTruthy()
    expect(screen.getByLabelText('Correo electrónico')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cerrar sesión' })).toBeNull()
  })
})

describe('App — con sesión', () => {
  it('muestra el badge, el email del usuario y el botón de cerrar sesión', () => {
    mockSession()
    render(<App />)

    expect(screen.getByText('Sesión iniciada')).toBeTruthy()
    expect(screen.getByText('lector@test.com')).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Cerrar sesión' }),
    ).toBeTruthy()
    // El formulario no debe estar visible con sesión activa.
    expect(screen.queryByLabelText('Correo electrónico')).toBeNull()
  })

  it('sin email muestra el uid como identificador', () => {
    mockSession(null)
    render(<App />)

    expect(screen.getByText('uid-1')).toBeTruthy()
  })

  it('al pulsar Cerrar sesión llama a signOutUser', async () => {
    mockSession()
    mocks.signOutUser.mockResolvedValueOnce({ ok: true })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    await waitFor(() => expect(mocks.signOutUser).toHaveBeenCalledTimes(1))
    // No hay mensaje de error cuando la operación tiene éxito.
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('muestra el mensaje de error cuando signOutUser devuelve ok:false', async () => {
    mockSession()
    mocks.signOutUser.mockResolvedValueOnce({
      ok: false,
      message: 'No se ha podido cerrar la sesión.',
    })
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('No se ha podido cerrar la sesión.')
  })
})

describe('App — estados de carga y error de suscripción', () => {
  it('muestra el spinner mientras comprueba la sesión', () => {
    mocks.useAuth.mockReturnValue({
      user: null,
      loading: true,
      error: null,
      isAuthenticated: false,
    })
    render(<App />)

    // El texto aparece dos veces: el span visualmente oculto del spinner y el
    // texto visible al lado.
    expect(screen.getAllByText('Comprobando sesión…').length).toBeGreaterThan(0)
    expect(screen.queryByLabelText('Correo electrónico')).toBeNull()
  })

  it('muestra el error de autenticación con role="alert"', () => {
    mocks.useAuth.mockReturnValue({
      user: null,
      loading: false,
      error: 'Error de autenticación: token caducado',
      isAuthenticated: false,
    })
    render(<App />)

    expect(screen.getByRole('alert').textContent).toContain(
      'Error de autenticación: token caducado',
    )
    expect(screen.queryByLabelText('Correo electrónico')).toBeNull()
  })
})