/** Espejo de los DTO de relatos del back (api-rest/story/dto). Mantener sincronizado a mano. */
import type { JSONContent } from '@tiptap/core'
import type { PublicAdaptationInfo } from './adaptation'

export type BookKind = 'PROLOGUE' | 'BOOK' | 'EPILOGUE'
export type ChapterStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED'
export type PublicationMode = 'DRAFT' | 'NOW' | 'SCHEDULE'

/** AdminChapterSummaryResponse */
export interface AdminChapterSummary {
  id: string
  title: string
  slug: string
  wordCount: number
  position: number
  status: ChapterStatus
  publishAt: string | null
  updatedAt: string
}

/** AdminBookResponse */
export interface AdminBook {
  id: string
  storyId: string
  kind: BookKind
  title: string
  slug: string
  description: string | null
  position: number
  chapters: AdminChapterSummary[]
}

/** AdminStoryResponse: un relato (saga) con sus libros en orden de lectura. */
export interface AdminStory {
  id: string
  title: string
  slug: string
  description: string | null
  position: number
  books: AdminBook[]
}

export interface StoryInput {
  title: string
  slug: string
  description: string | null
}

export interface BookInput {
  kind: BookKind
  title: string
  slug: string
  description: string | null
}

/** AdminChapterResponse */
export interface AdminChapter {
  id: string
  storyId: string
  bookId: string
  title: string
  slug: string
  content: JSONContent
  wordCount: number
  position: number
  status: ChapterStatus
  publishAt: string | null
  version: number
  updatedAt: string
}

export interface ChapterInput {
  title: string
  slug: string
  content: JSONContent
  version?: number
}

/** PublicBookResponse */
export interface StoryBook {
  kind: BookKind
  title: string
  slug: string
  description: string | null
  /** Idioma de titulo y descripcion: el pedido si estan traducidos; si no, 'es' (el original). */
  locale?: string
  chapters: { title: string; slug: string; wordCount: number; publishedAt: string; locale?: string }[]
}

/** PublicStorySummaryResponse */
export interface PublicStorySummary {
  title: string
  slug: string
  description: string | null
  locale?: string
  bookCount: number
  chapterCount: number
  wordCount: number
  lastPublishedAt: string | null
}

/** PublicStoryResponse */
export interface PublicStory {
  title: string
  slug: string
  description: string | null
  locale?: string
  books: StoryBook[]
}

export interface ChapterLink {
  bookSlug: string
  bookTitle: string
  slug: string
  title: string
}

/** PublicChapterResponse */
export interface PublicChapter {
  story: { title: string; slug: string }
  book: { kind: BookKind; title: string; slug: string }
  title: string
  slug: string
  content: JSONContent
  wordCount: number
  publishedAt: string
  updatedAt: string
  previous: ChapterLink | null
  next: ChapterLink | null
  /** Idioma de este texto ('es' el original). Ausente en respuestas antiguas. */
  locale?: string
  /** Idiomas en los que se puede leer: 'es' y las adaptaciones publicadas. */
  availableLocales?: string[]
  /** Solo si es una adaptacion: de que version del original deriva y si el original cambio despues. */
  adaptation?: PublicAdaptationInfo | null
}
