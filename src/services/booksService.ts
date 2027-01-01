import { collection, onSnapshot } from 'firebase/firestore'
import type { Book, ReadingStatus } from '../types/book'
import { getFirebase } from './firebase'

export type BooksUnsubscribe = () => void

// Resultado uniforme para las escrituras (mismo patrón que AuthResult):
// nunca lanza al llamante, solo devuelve éxito o un mensaje en español.
export type ServiceResult = { ok: true } | { ok: false; message: string }

// Datos necesarios para crear un libro: el servicio genera el id (auto-id de
// Firestore) y estampa los timestamps.
export type NewBook = Omit<Book, 'id' | 'createdAt' | 'updatedAt'>

// Valores válidos de status según el contrato Book de AGENTS.md.
const READING_STATUSES: readonly string[] = ['to-read', 'reading', 'read']

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

// authors/tags: si faltan o no son un array de cadenas, se devuelven vacíos
// para no contaminar la UI con datos mal formados.
function parseStringArray(value: unknown): string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
    ? (value as string[])
    : []
}

/**
 * Reconstrucción defensiva de un `Book` desde un documento de Firestore.
 *
 * Reglas:
 * - `id` siempre viene del id del doc.
 * - `title` (cadena no vacía) y `status` (valor válido) son obligatorios;
 *   si faltan o son incorrectos el doc se DESCARTA (null), para que un dato
 *   corrupto no rompa la UI.
 * - `createdAt`/`updatedAt` son obligatorios y numéricos; si no, se descarta.
 * - Los opcionales solo se incluyen si tienen el tipo correcto; si no, la
 *   clave NO existe en el objeto (nunca `undefined` explícito).
 */
function parseBook(snapshot: {
  id: string
  data: () => Record<string, unknown>
}): Book | null {
  const data = snapshot.data()
  const title = data['title']
  const status = data['status']

  if (!isNonEmptyString(title)) {
    return null
  }
  if (typeof status !== 'string' || !READING_STATUSES.includes(status)) {
    return null
  }

  const createdAt = data['createdAt']
  const updatedAt = data['updatedAt']
  if (typeof createdAt !== 'number' || typeof updatedAt !== 'number') {
    return null
  }

  const book: Book = {
    id: snapshot.id,
    title,
    authors: parseStringArray(data['authors']),
    status: status as ReadingStatus,
    tags: parseStringArray(data['tags']),
    createdAt,
    updatedAt,
  }

  // Opcionales: la clave solo existe si el tipo es el correcto.
  if (isNonEmptyString(data['openLibraryKey'])) {
    book.openLibraryKey = data['openLibraryKey']
  }
  if (isNonEmptyString(data['isbn'])) {
    book.isbn = data['isbn']
  }
  if (typeof data['coverId'] === 'number') {
    book.coverId = data['coverId']
  }
  if (typeof data['pageCount'] === 'number') {
    book.pageCount = data['pageCount']
  }
  if (typeof data['firstPublishYear'] === 'number') {
    book.firstPublishYear = data['firstPublishYear']
  }
  if (isNonEmptyString(data['startDate'])) {
    book.startDate = data['startDate']
  }
  if (isNonEmptyString(data['endDate'])) {
    book.endDate = data['endDate']
  }

  return book
}

/**
 * Suscripción en tiempo real a `users/{uid}/books`.
 *
 * Query simple de una sola colección, sin `orderBy` (evita índices
 * compuestos; con bibliotecas muy grandes haría falta paginación, fuera de
 * alcance de esta Issue). `onNext` recibe los libros YA reconstruidos desde
 * los docs (con el id del doc como id); los docs inválidos se descartan en
 * silencio. Devuelve el `unsubscribe` que entrega `onSnapshot`: el servicio
 * no depende de React, quien lo llame debe invocarlo al desmontar o cambiar
 * de usuario (regla 8 de AGENTS.md).
 *
 * Nota: si `getFirebase()` lanza por configuración incompleta, el error se
 * propaga; la UI comprueba la configuración con `checkFirebaseConfig()`
 * antes de suscribirse.
 */
export function subscribeToBooks(
  uid: string,
  onNext: (books: Book[]) => void,
  onError: (error: Error) => void,
): BooksUnsubscribe {
  const { db } = getFirebase()
  const booksRef = collection(db, 'users', uid, 'books')

  return onSnapshot(
    booksRef,
    (snapshot) => {
      const books: Book[] = []
      snapshot.forEach((docSnapshot) => {
        const book = parseBook(docSnapshot)
        if (book !== null) {
          books.push(book)
        }
      })
      onNext(books)
    },
    onError,
  )
}