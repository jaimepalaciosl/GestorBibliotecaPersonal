import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'

// Las seis variables de Firebase definidas en .env.example.
export const REQUIRED_FIREBASE_ENV_VARS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
] as const

export type FirebaseEnvVar = (typeof REQUIRED_FIREBASE_ENV_VARS)[number]

export type FirebaseEnv = Partial<Record<FirebaseEnvVar, string>>

export interface FirebaseAppConfig {
  apiKey: string
  authDomain: string
  projectId: string
  storageBucket: string
  messagingSenderId: string
  appId: string
}

// Función pura: recibe el entorno (por defecto, el de Vite) y lanza un error
// claro si falta alguna variable. El parámetro permite probar la validación
// fuera del navegador sin credenciales reales.
export function getFirebaseConfig(
  env: FirebaseEnv = import.meta.env ?? {},
): FirebaseAppConfig {
  const missing = REQUIRED_FIREBASE_ENV_VARS.filter((name) => !env[name])

  if (missing.length > 0) {
    throw new Error(
      `Faltan variables de entorno de Firebase: ${missing.join(', ')}. ` +
        'Crea un archivo .env a partir de .env.example, completa los valores ' +
        'y reinicia el servidor de desarrollo.',
    )
  }

  return {
    apiKey: env.VITE_FIREBASE_API_KEY as string,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string,
    projectId: env.VITE_FIREBASE_PROJECT_ID as string,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
    appId: env.VITE_FIREBASE_APP_ID as string,
  }
}

// Función pura: valida el entorno sin inicializar Firebase. Devuelve null si
// todo está correcto, o el mensaje de error con las variables que faltan.
export function checkFirebaseConfig(): string | null {
  try {
    getFirebaseConfig()
    return null
  } catch (error) {
    return error instanceof Error
      ? error.message
      : 'Error desconocido de configuración de Firebase'
  }
}

export interface FirebaseInstances {
  app: FirebaseApp
  auth: Auth
  db: Firestore
}

let cachedInstances: FirebaseInstances | null = null

// Inicialización perezosa (singleton): un .env ausente o incompleto no rompe
// la carga del módulo; el error lo recoge quien llama y lo muestra la interfaz.
export function getFirebase(): FirebaseInstances {
  if (!cachedInstances) {
    const app = initializeApp(getFirebaseConfig())
    cachedInstances = {
      app,
      auth: getAuth(app),
      db: getFirestore(app),
    }
  }
  return cachedInstances
}