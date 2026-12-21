import type { JSONContent } from '@tiptap/core'
import type { BookKind } from './story'

/**
 * Adaptaciones al ingles (el español es siempre el original). Espejo de los DTO del back
 * (`api/rest/adaptation/dto` y los records del modelo que el API devuelve tal cual).
 */

/** Derivado en el back; nunca se guarda. */
export type AdaptationStatus =
  | 'DRAFT'
  | 'GENERATING'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'OUTDATED'
  | 'FAILED'

export type RevisionStatus = 'PROPOSED' | 'APPROVED' | 'DISCARDED' | 'SUPERSEDED'
export type RevisionOrigin = 'AI' | 'MANUAL'
export type GenerationStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'
export type GlossaryTreatment = 'KEEP' | 'OFFICIAL' | 'PROPER_NOUN' | 'TRANSLATE'

/** RevisionSummaryResponse */
export interface RevisionSummary {
  id: string
  adaptationId: string
  number: number
  /** Version del capitulo en español de la que deriva. */
  sourceVersion: number
  title: string
  wordCount: number
  origin: RevisionOrigin
  status: RevisionStatus
  editVersion: number
  generationId: string | null
  baseRevisionId: string | null
  createdAt: string
  updatedAt: string
  reviewedAt: string | null
}

/** RevisionResponse: la version con su texto y el original del que deriva. */
export interface Revision {
  revision: RevisionSummary
  content: JSONContent
  sourceTitle: string
  sourceContent: JSONContent
}

/** GenerationResponse */
export interface Generation {
  id: string
  adaptationId: string
  status: GenerationStatus
  sourceVersion: number
  provider: string
  /** Modelo que respondio (el configurado hasta la primera respuesta). */
  model: string
  promptVersion: string
  reuseUnchanged: boolean
  attempts: number
  segmentsTotal: number
  segmentsDone: number
  segmentsReused: number
  sourceWords: number
  inputTokens: number
  outputTokens: number
  /** USD; 0 si no hay precios configurados en el back. */
  estimatedCost: number
  revisionId: string | null
  errorMessage: string | null
  createdAt: string
  startedAt: string | null
  completedAt: string | null
}

/** AdaptationResponse */
export interface Adaptation {
  id: string
  chapterId: string
  locale: string
  status: AdaptationStatus
  chapterVersion: number
  outdated: boolean
  lockVersion: number
  current: RevisionSummary | null
  published: RevisionSummary | null
  publishedAt: string | null
  pending: RevisionSummary[]
  lastGeneration: Generation | null
  createdAt: string
  updatedAt: string
}

/** SourceResponse: el capitulo en español actual. */
export interface AdaptationSource {
  chapterId: string
  bookId: string
  title: string
  slug: string
  version: number
  wordCount: number
  content: JSONContent
}

/** AdaptationServiceInfo */
export interface AdaptationServiceInfo {
  configured: boolean
  provider: string
  model: string
  sourceLocale: string
  targetLocales: string[]
  maxGenerationsPerDay: number
  pricesConfigured: boolean
}

export interface GlossaryTerm {
  id: string
  sourceLocale: string
  targetLocale: string
  sourceTerm: string
  targetTerm: string
  treatment: GlossaryTreatment
  notes: string | null
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface StyleGuide {
  targetLocale: string
  narrativeVoice: string | null
  tone: string | null
  formality: string | null
  dialogueStyle: string | null
  properNouns: string | null
  terminology: string | null
  culturalAdaptation: string | null
  emotionalIntent: string | null
  additionalRules: string | null
  version: number
  updatedAt: string | null
}

export const STYLE_GUIDE_FIELDS = [
  'narrativeVoice',
  'tone',
  'formality',
  'dialogueStyle',
  'properNouns',
  'terminology',
  'culturalAdaptation',
  'emotionalIntent',
  'additionalRules',
] as const

export type StyleGuideField = (typeof STYLE_GUIDE_FIELDS)[number]

export interface ChapterCost {
  chapterId: string
  bookTitle: string
  chapterTitle: string
  words: number
  adapted: boolean
  generations: number
  succeeded: number
  inputTokens: number
  outputTokens: number
  cost: number
  lastModel: string | null
}

export interface AdaptationCostReport {
  storyId: string
  locale: string
  chapters: ChapterCost[]
  totalWords: number
  totalGenerations: number
  inputTokens: number
  outputTokens: number
  totalCost: number
  costPerThousandWords: number | null
  inputTokensPerThousand: number | null
  outputTokensPerThousand: number | null
  pendingWords: number
  projectedCost: number | null
  models: string[]
  pricesConfigured: boolean
}

/** Idioma de una version publica del capitulo (PublicChapterResponse.adaptation). */
export interface PublicAdaptationInfo {
  sourceLocale: string
  sourceVersion: number
  outdated: boolean
  publishedAt: string | null
}

export const ADAPTATION_STATUS_COLOR: Record<AdaptationStatus, string> = {
  DRAFT: 'grey-7',
  GENERATING: 'info',
  PENDING_REVIEW: 'warning',
  APPROVED: 'primary',
  PUBLISHED: 'positive',
  OUTDATED: 'orange-9',
  FAILED: 'negative',
}

/** Formato de coste en USD con los decimales que hacen falta para importes pequeños. */
export function formatCost(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const digits = value !== 0 && Math.abs(value) < 0.01 ? 4 : 2
  return `$${value.toFixed(digits)}`
}

/** AiHistory: generaciones con IA de un periodo (capitulos y titulos) con sus totales. */
export interface AiHistoryEntry {
  id: string
  createdAt: string
  kind: 'CHAPTER' | 'STORY' | 'BOOK'
  entityId: string | null
  storyId: string | null
  storyTitle: string | null
  title: string | null
  targetLocale: string | null
  status: GenerationStatus
  provider: string
  model: string
  promptVersion: string
  attempts: number
  segments: number
  sourceWords: number
  inputTokens: number
  outputTokens: number
  estimatedCost: number
  errorMessage: string | null
}

export interface AiHistory {
  from: string
  to: string
  entries: AiHistoryEntry[]
  truncated: boolean
  generations: number
  succeeded: number
  failed: number
  inputTokens: number
  outputTokens: number
  estimatedCost: number
  models: string[]
}

/** TitleAdaptationResponse: titulo y descripcion de un relato o libro en otro idioma (propuesta y publicado). */
export interface TitleText {
  title: string
  description: string | null
}

export interface TitleGeneration {
  id: string
  provider: string
  model: string
  promptVersion: string
  status: 'SUCCEEDED' | 'FAILED'
  attempts: number
  inputTokens: number
  outputTokens: number
  estimatedCost: number
  errorMessage: string | null
  createdAt: string
}

export interface TitleAdaptation {
  kind: 'STORY' | 'BOOK'
  entityId: string
  bookKind: BookKind | null
  targetLocale: string
  source: TitleText | null
  proposal: TitleText | null
  proposalOrigin: RevisionOrigin | null
  proposedAt: string | null
  proposalOutdated: boolean
  published: TitleText | null
  publishedAt: string | null
  publishedOutdated: boolean
  lockVersion: number
  generations: TitleGeneration[]
}
