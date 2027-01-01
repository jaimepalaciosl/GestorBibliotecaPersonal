// Contrato de datos base de AGENTS.md (fuente única; no cambiar sin plan aprobado).

export type ReadingStatus = 'to-read' | 'reading' | 'read'

export interface BookSearchResult {
  openLibraryKey: string
  title: string
  authors: string[] // [] si no hay autor
  coverId?: number
  isbn?: string
  pageCount?: number
  firstPublishYear?: number
}

export interface Book {
  id: string
  openLibraryKey?: string // ausente en libros añadidos a mano
  title: string
  authors: string[]
  coverId?: number
  isbn?: string
  pageCount?: number
  firstPublishYear?: number
  status: ReadingStatus
  startDate?: string // 'YYYY-MM-DD'
  endDate?: string // 'YYYY-MM-DD'
  tags: string[]
  createdAt: number
  updatedAt: number
}