import { describe, expect, it } from 'vitest'
import { mapAuthError } from './authService'

// Firebase-like error with a `code` property (duck typing, as the service does).
function firebaseError(code: string): { code: string } {
  return { code }
}

describe('mapAuthError', () => {
  describe('credenciales incorrectas (signIn)', () => {
    it.each([
      'auth/invalid-credential',
      'auth/user-not-found',
      'auth/wrong-password',
    ])('mapea %s al mensaje genérico en signIn', (code) => {
      expect(mapAuthError(firebaseError(code), 'signIn')).toBe(
        'Correo o contraseña incorrectos.',
      )
    })

    it.each([
      'auth/invalid-credential',
      'auth/user-not-found',
      'auth/wrong-password',
    ])(
      'en signUp cae al mensaje por defecto (no revela el código): %s',
      (code) => {
        expect(mapAuthError(firebaseError(code), 'signUp')).toBe(
          'No se ha podido crear la cuenta. Inténtalo de nuevo.',
        )
      },
    )
  })

  it('mapea auth/invalid-email', () => {
    expect(mapAuthError(firebaseError('auth/invalid-email'), 'signIn')).toBe(
      'El correo electrónico no es válido.',
    )
    expect(mapAuthError(firebaseError('auth/invalid-email'), 'signUp')).toBe(
      'El correo electrónico no es válido.',
    )
  })

  it('mapea auth/email-already-in-use', () => {
    expect(mapAuthError(firebaseError('auth/email-already-in-use'), 'signUp')).toBe(
      'Ya existe una cuenta con ese correo electrónico.',
    )
  })

  it('mapea auth/weak-password', () => {
    expect(mapAuthError(firebaseError('auth/weak-password'), 'signUp')).toBe(
      'La contraseña es demasiado débil. Debe tener al menos 6 caracteres.',
    )
  })

  it('mapea auth/missing-password', () => {
    expect(mapAuthError(firebaseError('auth/missing-password'), 'signIn')).toBe(
      'Introduce la contraseña.',
    )
  })

  it('mapea auth/too-many-requests', () => {
    expect(mapAuthError(firebaseError('auth/too-many-requests'), 'signIn')).toBe(
      'Demasiados intentos. Inténtalo de nuevo más tarde.',
    )
  })

  it('mapea auth/network-request-failed', () => {
    expect(
      mapAuthError(firebaseError('auth/network-request-failed'), 'signIn'),
    ).toBe('Error de red. Comprueba tu conexión e inténtalo de nuevo.')
  })

  it('mapea auth/operation-not-allowed (proveedor desactivado en Firebase)', () => {
    expect(
      mapAuthError(firebaseError('auth/operation-not-allowed'), 'signIn'),
    ).toBe('El método de inicio de sesión no está activado en Firebase.')
  })

  describe('mensaje por defecto según la acción', () => {
    it('usa el mensaje de signIn para códigos desconocidos', () => {
      expect(mapAuthError(firebaseError('auth/unknown-code'), 'signIn')).toBe(
        'No se ha podido iniciar sesión. Inténtalo de nuevo.',
      )
    })

    it('usa el mensaje de signUp para códigos desconocidos', () => {
      expect(mapAuthError(firebaseError('auth/unknown-code'), 'signUp')).toBe(
        'No se ha podido crear la cuenta. Inténtalo de nuevo.',
      )
    })
  })

  describe('entradas que no son errores de Firebase', () => {
    it('Error sin code devuelve el mensaje por defecto sin exponer su message', () => {
      const message = mapAuthError(new Error('boom'), 'signIn')
      expect(message).toBe('No se ha podido iniciar sesión. Inténtalo de nuevo.')
      expect(message).not.toContain('boom')
    })

    it('null devuelve el mensaje por defecto', () => {
      expect(mapAuthError(null, 'signIn')).toBe(
        'No se ha podido iniciar sesión. Inténtalo de nuevo.',
      )
      expect(mapAuthError(null, 'signUp')).toBe(
        'No se ha podido crear la cuenta. Inténtalo de nuevo.',
      )
    })

    it('undefined devuelve el mensaje por defecto', () => {
      expect(mapAuthError(undefined, 'signIn')).toBe(
        'No se ha podido iniciar sesión. Inténtalo de nuevo.',
      )
    })

    it('una string devuelve el mensaje por defecto', () => {
      expect(mapAuthError('auth/invalid-credential', 'signIn')).toBe(
        'No se ha podido iniciar sesión. Inténtalo de nuevo.',
      )
    })

    it('un objeto sin code devuelve el mensaje por defecto', () => {
      expect(mapAuthError({ message: 'algo' }, 'signUp')).toBe(
        'No se ha podido crear la cuenta. Inténtalo de nuevo.',
      )
    })
  })
})