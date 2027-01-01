import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
}))

vi.mock('../services/authService', () => ({
  signInWithEmailPassword: mocks.signIn,
  signUpWithEmailPassword: mocks.signUp,
}))

import AuthForm from './AuthForm'

function fillLoginForm() {
  fireEvent.change(screen.getByLabelText('Correo electrónico'), {
    target: { value: 'libro@test.com' },
  })
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'secreto123' },
  })
}

function switchToRegister() {
  fireEvent.click(
    screen.getByRole('button', { name: '¿No tienes cuenta? Regístrate' }),
  )
}

function fillRegisterForm(password = 'secreto123', confirm = password) {
  fireEvent.change(screen.getByLabelText('Correo electrónico'), {
    target: { value: 'libro@test.com' },
  })
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: password },
  })
  fireEvent.change(screen.getByLabelText('Repite la contraseña'), {
    target: { value: confirm },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('AuthForm — render inicial (modo login)', () => {
  it('muestra el título de login, los campos y el conmutador a registro', () => {
    render(<AuthForm />)

    expect(
      screen.getByRole('heading', { name: 'Iniciar sesión' }),
    ).toBeTruthy()
    expect(screen.getByLabelText('Correo electrónico').getAttribute('type')).toBe(
      'email',
    )
    expect(screen.getByLabelText('Contraseña').getAttribute('type')).toBe(
      'password',
    )
    // En login no hay confirmación ni texto de ayuda de longitud.
    expect(screen.queryByLabelText('Repite la contraseña')).toBeNull()
    expect(screen.queryByText(/al menos 6 caracteres/)).toBeNull()
    expect(
      screen.getByRole('button', { name: '¿No tienes cuenta? Regístrate' }),
    ).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('los labels están asociados a los inputs (htmlFor/id)', () => {
    render(<AuthForm />)

    expect(document.getElementById('auth-email')).toBe(
      screen.getByLabelText('Correo electrónico'),
    )
    expect(document.getElementById('auth-password')).toBe(
      screen.getByLabelText('Contraseña'),
    )
  })
})

describe('AuthForm — alternancia de modo', () => {
  it('al pasar a registro muestra la confirmación y la ayuda de longitud', () => {
    render(<AuthForm />)

    switchToRegister()

    expect(screen.getByRole('heading', { name: 'Crear cuenta' })).toBeTruthy()
    expect(screen.getByLabelText('Repite la contraseña')).toBeTruthy()
    expect(
      screen.getByText('La contraseña debe tener al menos 6 caracteres.'),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: '¿Ya tienes cuenta? Inicia sesión' }),
    ).toBeTruthy()
  })

  it('al cambiar de modo se limpia un error previo', async () => {
    mocks.signIn.mockResolvedValueOnce({
      ok: false,
      message: 'Correo o contraseña incorrectos.',
    })
    render(<AuthForm />)

    fillLoginForm()
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))
    await screen.findByRole('alert')

    switchToRegister()

    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('AuthForm — validación local de confirmación', () => {
  it('confirmación que no coincide muestra el error y NO llama al servicio', () => {
    render(<AuthForm />)

    switchToRegister()
    fillRegisterForm('secreto123', 'otrasucas')
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    expect(screen.getByRole('alert').textContent).toContain(
      'Las contraseñas no coinciden.',
    )
    expect(mocks.signUp).not.toHaveBeenCalled()
    expect(mocks.signIn).not.toHaveBeenCalled()
  })
})

describe('AuthForm — envío correcto', () => {
  it('en login llama a signInWithEmailPassword con las credenciales', async () => {
    mocks.signIn.mockResolvedValueOnce({ ok: true })
    render(<AuthForm />)

    fillLoginForm()
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    await waitFor(() =>
      expect(mocks.signIn).toHaveBeenCalledExactlyOnceWith({
        email: 'libro@test.com',
        password: 'secreto123',
      }),
    )
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('en registro llama a signUpWithEmailPassword con las credenciales', async () => {
    mocks.signUp.mockResolvedValueOnce({ ok: true })
    render(<AuthForm />)

    switchToRegister()
    fillRegisterForm()
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }))

    await waitFor(() =>
      expect(mocks.signUp).toHaveBeenCalledExactlyOnceWith({
        email: 'libro@test.com',
        password: 'secreto123',
      }),
    )
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('AuthForm — errores del servicio', () => {
  it('muestra el mensaje devuelto por el servicio con role="alert"', async () => {
    mocks.signIn.mockResolvedValueOnce({
      ok: false,
      message: 'Correo o contraseña incorrectos.',
    })
    render(<AuthForm />)

    fillLoginForm()
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Correo o contraseña incorrectos.',
    )
  })
})

describe('AuthForm — estado de envío', () => {
  it('deshabilita el botón y muestra spinner mientras la petición está en vuelo', async () => {
    let resolveSignIn: (value: { ok: true }) => void = () => {}
    mocks.signIn.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSignIn = resolve
      }),
    )
    render(<AuthForm />)

    fillLoginForm()
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

    const submitButton = await screen.findByRole('button', { name: 'Entrando…' })
    expect((submitButton as HTMLButtonElement).disabled).toBe(true)
    expect(
      (
        screen.getByRole('button', {
          name: '¿No tienes cuenta? Regístrate',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true)
    expect(document.querySelector('.spinner-border')).not.toBeNull()

    resolveSignIn({ ok: true })
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Iniciar sesión' }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    )
  })

  it('no permite un segundo envío mientras hay uno en vuelo', async () => {
    let resolveSignIn: (value: { ok: true }) => void = () => {}
    mocks.signIn.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSignIn = resolve
      }),
    )
    render(<AuthForm />)

    fillLoginForm()
    const form = (
      screen.getByRole('button', { name: 'Iniciar sesión' }) as HTMLButtonElement
    ).form
    if (!form) throw new Error('El botón de envío debería estar dentro del form')

    // Doble submit (doble clic / Enter rápido): el segundo se descarta por la
    // guarda `if (submitting) return`.
    fireEvent.submit(form)
    await waitFor(() => expect(mocks.signIn).toHaveBeenCalledTimes(1))
    fireEvent.submit(form)

    // El segundo submit no debe generar ninguna llamada adicional.
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(mocks.signIn).toHaveBeenCalledTimes(1)
    resolveSignIn({ ok: true })
  })
})