/** Respuestas del API de sincronizacion (/api/admin/sync), espejo de los records del back. */
import type { ManuscriptLimits } from 'src/sync/manuscript'

export type { ManuscriptLimits }

export type SyncStatus = 'UPLOADING' | 'ANALYZED' | 'APPLIED' | 'CANCELLED'
export type ItemKind = 'BOOK' | 'CHAPTER'
export type ItemStatus = 'NEW' | 'MODIFIED' | 'UNCHANGED' | 'ABSENT' | 'CONFLICT'
export type NoticeLevel = 'INFO' | 'WARNING' | 'ERROR'
export type SectionKind = 'PROLOGUE' | 'BOOK' | 'EPILOGUE'
export type StructureRole = 'CHAPTER' | 'TEXT'

export interface SyncSessionInfo {
  id: string
  storyId: string | null
  newStoryTitle: string | null
  fileName: string
  format: 'DOCX' | 'PDF'
  fileSize: number
  fileSha256?: string
  extractorVersion?: string
  status: SyncStatus
  blockCount: number
  nextChunk: number
  imageCount: number
  imageBytes: number
  /** El administrador acepto aplicar el orden del documento. */
  applyDocumentOrder?: boolean
  createdAt: string
  updatedAt: string
  expiresAt: string
}

export interface SyncNotice {
  code: string
  level: NoticeLevel
  detail: string | null
  seq: number | null
}

export interface DetectedChapter {
  key: string
  ordinal: number
  declaredNumber: number | null
  title: string | null
  headingSeq: number | null
  fromSeq: number
  toSeq: number
  anchor: string | null
  confidence: number
  notices: SyncNotice[]
}

export interface DetectedSection {
  key: string
  kind: SectionKind
  number: number | null
  title: string | null
  headingSeq: number
  chapters: DetectedChapter[]
  notices: SyncNotice[]
}

export interface HeadingCandidate {
  seq: number
  text: string
  detectedAs: StructureRole
  reason: string
  score: number
}

export interface DetectedOutline {
  sections: DetectedSection[]
  doubtful: HeadingCandidate[]
  notices: SyncNotice[]
}

export interface MatchCandidate {
  targetId: string
  title: string
  bookId: string | null
  bookTitle: string | null
  score: number
  contentSimilarity: number
  titleSimilarity: number
  numberMatches: boolean
  reason: string
}

export interface SyncChanges {
  titleFrom: string | null
  titleTo: string | null
  slugFrom: string | null
  slugTo: string | null
  wordsFrom: number
  wordsTo: number
  contentChanged: boolean
  imagesKept: number
  imagesAdded: number
  imagesRemoved: number
}

export interface SyncItem {
  key: string
  kind: ItemKind
  status: ItemStatus
  parentKey: string | null
  title: string | null
  ordinal: number | null
  targetId: string | null
  targetTitle: string | null
  targetBookId: string | null
  targetVersion: number | null
  targetUpdatedAt: string | null
  /** Estado de publicacion del capitulo actual (solo informativo: la sincronizacion nunca lo cambia). */
  publication: string | null
  candidates: MatchCandidate[]
  included: boolean
  updateSlug: boolean
  changes: SyncChanges | null
  notices: SyncNotice[]
}

export interface SyncSummary {
  books: number
  chapters: number
  created: number
  modified: number
  unchanged: number
  absent: number
  conflicts: number
  withErrors: number
  included: number
}

export interface SyncAnalysis {
  storyId: string | null
  baseRevision: number | null
  outline: DetectedOutline
  items: SyncItem[]
  summary: SyncSummary
  orderDiffers: boolean
  notices: SyncNotice[]
  analyzedAt: string
  /** Cambios de orden que propone el documento (solo se aplican si el administrador los acepta). */
  reorder?: OrderChange[]
}

export interface OrderEntry {
  /** null: se crea con esta sincronizacion. */
  id: string | null
  /** null: el documento no lo trae (conserva su lugar). */
  itemKey: string | null
  title: string | null
}

export interface OrderChange {
  kind: ItemKind
  parentKey: string | null
  parentId: string | null
  parentTitle: string | null
  current: OrderEntry[]
  proposed: OrderEntry[]
}

export interface ReportLine {
  itemKey: string
  kind: ItemKind
  action: string
  title: string | null
  targetId: string | null
  detail: string | null
  moved?: boolean
  /** Bloque del titulo en el documento (para poner ahi el marcador del capitulo). */
  headingSeq?: number | null
}

export interface SyncReport {
  storyId: string
  storyCreated: boolean
  booksCreated: number
  booksRenamed: number
  chaptersCreated: number
  chaptersUpdated: number
  unchanged: number
  excluded: number
  absent: number
  imagesUploaded: number
  lines: ReportLine[]
  appliedAt: string
  booksMoved?: number
  chaptersMoved?: number
}

export interface SyncView {
  session: SyncSessionInfo
  analysis: SyncAnalysis | null
  report: SyncReport | null
}

export interface SyncDecision {
  itemKey: string
  include?: boolean | null
  matchTo?: string | null
  updateSlug?: boolean | null
}

export interface StructureOverride {
  seq: number
  role: StructureRole
}

export interface ChapterComparison {
  itemKey: string
  title: string | null
  incoming: unknown
  currentTitle: string | null
  current: unknown
}
