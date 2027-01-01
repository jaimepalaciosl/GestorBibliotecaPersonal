import { beforeEach, describe, expect, it, vi } from 'vitest'

// Mocks declared with vi.hoisted so the factory below can reference them.
const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  createUser: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChanged: vi.fn(),
  getFirebase: vi.fn(),
}))

vi.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: mocks.signIn,
  createUserWithEmailAndPassword: mocks.createUser,
  signOut: mocks.signOut,
  onAuthStateChanged: mocks.onAuthStateChanged,
}))

vi.mock('./firebase', () => ({
  getFirebase: mocks.getFirebase,
}))

import {
  mapAuthError,
  signInWithEmailPassword,
  signOutUser,
  signUpWithEmailPassword,
} from './authService'

const fakeAuth = { name: 'fake-auth' } as never
const credentials = { email: 'libro@test.com', password: 'secreto123' }

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getFirebase.mockReturnValue({ auth: fakeAuth })
})

describe('signInWithEmailPassword', () => {
  it('devuelve { ok: true } y llama a signInWithEmailAndPassword con las credenciales', async () => {
    mocks.signIn.mockResolvedValueOnce({ user: { uid: 'u1' } })

    const result = await signInWithEmailPassword(credentials)

    expect(result).toEqual({ ok: true })
    expect(mocks.signIn).toHaveBeenCalledExactlyOnceWith(
      fakeAuth,
      'libro@test.com',
      'secreto123',
    )
  })

  it('mapea el error de Firebase a un AuthResult sin lanzar', async () => {
    mocks.signIn.mockRejectedValueOnce({ code: 'auth/wrong-password' })

    const result = await signInWithEmailPassword(credentials)

    expect(result).toEqual({
      ok: false,
      message: mapAuthError({ code: 'auth/wrong-password' }, 'signIn'),
    })
    expect(result.ok === false && result.message).toBe(
      'Correo o contraseña incorrectos.',
    )
  })

  it('no lanza si getFirebase falla por configuración incompleta', async () => {
    mocks.getFirebase.mockImplementationOnce(() => {
      throw new Error('Faltan variables de entorno de Firebase')
    })

    const result = await signInWithEmailPassword(credentials)

    expect(result).toEqual({
      ok: false,
      message: 'No se ha podido iniciar sesión. Inténtalo de nuevo.',
    })
    expect(mocks.signIn).not.toHaveBeenCalled()
  })
})

describe('signUpWithEmailPassword', () => {
  it('devuelve { ok: true } y llama a createUserWithEmailAndPassword con las credenciales', async () => {
    mocks.createUser.mockResolvedValueOnce({ user: { uid: 'u2' } })

    const result = await signUpWithEmailPassword(credentials)

    expect(result).toEqual({ ok: true })
    expect(mocks.createUser).toHaveBeenCalledExactlyOnceWith(
      fakeAuth,
      'libro@test.com',
      'secreto123',
    )
  })

  it('mapea email-already-in-use sin lanzar', async () => {
    mocks.createUser.mockRejectedValueOnce({
      code: 'auth/email-already-in-use',
    })

    const result = await signUpWithEmailPassword(credentials)

    expect(result).toEqual({
      ok: false,
      message: 'Ya existe una cuenta con ese correo electrónico.',
    })
  })

  it('no lanza si getFirebase falla por configuración incompleta', async () => {
    mocks.getFirebase.mockImplementationOnce(() => {
      throw new Error('Faltan variables de entorno de Firebase')
    })

    const result = await signUpWithEmailPassword(credentials)

    expect(result).toEqual({
      ok: false,
      message: 'No se ha podido crear la cuenta. Inténtalo de nuevo.',
    })
    expect(mocks.createUser).not.toHaveBeenCalled()
  })
})

describe('signOutUser', () => {
  it('devuelve { ok: true } y llama a signOut con la instancia de auth', async () => {
    mocks.signOut.mockResolvedValueOnce(undefined)

    const result = await signOutUser()

    expect(result).toEqual({ ok: true })
    expect(mocks.signOut).toHaveBeenCalledExactlyOnceWith(fakeAuth)
  })

  it('devuelve su mensaje propio de cierre de sesión cuando falla', async () => {
    mocks.signOut.mockRejectedValueOnce({ code: 'auth/network-request-failed' })

    const result = await signOutUser()

    expect(result).toEqual({
      ok: false,
      message: 'No se ha podido cerrar la sesión.',
    })
  })

  it('no lanza si getFirebase falla por configuración incompleta', async () => {
    mocks.getFirebase.mockImplementationOnce(() => {
      throw new Error('Faltan variables de entorno de Firebase')
    })

    const result = await signOutUser()

    expect(result).toEqual({
      ok: false,
      message: 'No se ha podido cerrar la sesión.',
    })
    expect(mocks.signOut).not.toHaveBeenCalled()
  })
})