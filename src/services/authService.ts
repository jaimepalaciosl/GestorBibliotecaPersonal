import { onAuthStateChanged, type User } from 'firebase/auth'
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