import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'
import { getFirebase } from './firebase'

export type AuthUnsubscribe = () => void

// Suscripción al estado de autenticación. Devuelve el `unsubscribe` y no
// depende de React: quien la llame (por ejemplo, el hook useAuth) debe
// invocarla al desmontar o cambiar de usuario (regla 8 de AGENTS.md).
export function subscribeToAuthState(
  onUserChanged: (user: User | null) => void,
  onError: (error: Error) => void,
): AuthUnsubscribe {
  const { auth } = getFirebase()
  return onAuthStateChanged(auth, onUserChanged, onError)
}

// Uniform result for every auth action: never throws at the caller, it only
// returns success or a Spanish message ready to show.
export type AuthResult = { ok: true } | { ok: false; message: string }

export interface AuthCredentials {
  email: string
  password: string
}

export type AuthAction = 'signIn' | 'signUp'

// Default message when the error has no `code` (e.g. a configuration error
// thrown by getFirebase()) or the code is not in the map.
function getDefaultAuthMessage(action: AuthAction): string {
  return action === 'signIn'
    ? 'No se ha podido iniciar sesión. Inténtalo de nuevo.'
    : 'No se ha podido crear la cuenta. Inténtalo de nuevo.'
}

// Pure function: translates any unknown error into a Spanish message ready
// to show. Detects the code by duck typing (without importing concrete
// Firebase classes) and avoids revealing which credential failed on signIn.
export function mapAuthError(error: unknown, action: AuthAction): string {
  const code =
    typeof error === 'object' && error !== null
      ? (error as { code?: string }).code
      : undefined

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      // The generic message only makes sense for signIn; on signUp these
      // codes should not occur, so fall back to the default message.
      return action === 'signIn'
        ? 'Correo o contraseña incorrectos.'
        : getDefaultAuthMessage(action)
    case 'auth/invalid-email':
      return 'El correo electrónico no es válido.'
    case 'auth/email-already-in-use':
      return 'Ya existe una cuenta con ese correo electrónico.'
    case 'auth/weak-password':
      return 'La contraseña es demasiado débil. Debe tener al menos 6 caracteres.'
    case 'auth/missing-password':
      return 'Introduce la contraseña.'
    case 'auth/too-many-requests':
      return 'Demasiados intentos. Inténtalo de nuevo más tarde.'
    case 'auth/network-request-failed':
      return 'Error de red. Comprueba tu conexión e inténtalo de nuevo.'
    case 'auth/operation-not-allowed':
      // Helpful when Email/Password is not enabled in the Firebase console.
      return 'El método de inicio de sesión no está activado en Firebase.'
    default:
      // Without `code` (configuration error, etc.) the raw message is not
      // exposed: only the per-action default.
      return getDefaultAuthMessage(action)
  }
}

export async function signInWithEmailPassword(
  credentials: AuthCredentials,
): Promise<AuthResult> {
  try {
    // getFirebase() may throw if the .env is missing; the try/catch covers it.
    const { auth } = getFirebase()
    await signInWithEmailAndPassword(
      auth,
      credentials.email,
      credentials.password,
    )
    return { ok: true }
  } catch (error) {
    return { ok: false, message: mapAuthError(error, 'signIn') }
  }
}

export async function signUpWithEmailPassword(
  credentials: AuthCredentials,
): Promise<AuthResult> {
  try {
    const { auth } = getFirebase()
    await createUserWithEmailAndPassword(
      auth,
      credentials.email,
      credentials.password,
    )
    return { ok: true }
  } catch (error) {
    return { ok: false, message: mapAuthError(error, 'signUp') }
  }
}

export async function signOutUser(): Promise<AuthResult> {
  try {
    const { auth } = getFirebase()
    await signOut(auth)
    return { ok: true }
  } catch {
    // Dedicated signOut message: it does not depend on the per-action map.
    return { ok: false, message: 'No se ha podido cerrar la sesión.' }
  }
}