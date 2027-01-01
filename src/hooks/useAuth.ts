import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { checkFirebaseConfig } from '../services/firebase'
import { subscribeToAuthState } from '../services/authService'

export interface UseAuthResult {
  user: User | null
  loading: boolean
  error: string | null
  isAuthenticated: boolean
}

// Estado mínimo de sesión: valida la configuración de forma pura durante el
// render y, si es correcta, se suscribe a onAuthStateChanged a través del
// servicio (que devuelve el unsubscribe) y lo limpia al desmontar.
export function useAuth(): UseAuthResult {
  const [user, setUser] = useState<User | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)
  const [resolved, setResolved] = useState(false)

  // Con el entorno incompleto no hay suscripción posible: el error se muestra
  // directamente y el estado de carga queda resuelto.
  const configError = checkFirebaseConfig()

  useEffect(() => {
    if (configError !== null) return

    const unsubscribe = subscribeToAuthState(
      (currentUser) => {
        setUser(currentUser)
        setAuthError(null)
        setResolved(true)
      },
      (error) => {
        setAuthError(`Error de autenticación: ${error.message}`)
        setResolved(true)
      },
    )

    return () => {
      unsubscribe()
    }
  }, [configError])

  const error = configError ?? authError
  const loading = configError === null && !resolved

  return { user, loading, error, isAuthenticated: user !== null }
}