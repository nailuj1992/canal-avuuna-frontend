/**
 * Manuscrito intermedio: lo que el navegador extrae de un documento y envia al back (espejo de
 * model/sync/ManuscriptBlock y ManuscriptLimits del back). El back lo vuelve a validar todo.
 */
export type BlockType = 'PARAGRAPH' | 'LIST_ITEM' | 'IMAGE' | 'PAGE_BREAK' | 'SCENE_BREAK' | 'UNSUPPORTED'

export interface ManuscriptRun {
  text: string
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
}

export interface ListInfo {
  ordered: boolean
  level: number
  start: number | null
}

export interface ManuscriptBlock {
  seq: number
  type: BlockType
  runs: ManuscriptRun[]
  styleId: string | null
  styleName: string | null
  outlineLevel: number | null
  align: 'left' | 'center' | 'right' | 'justify' | null
  relativeSize: number | null
  pageBreakBefore: boolean
  quote: boolean
  list: ListInfo | null
  imageSha256: string | null
  imageAlt: string | null
  page: number | null
  anchor: string | null
  warnings: string[]
}

/** ManuscriptLimits del back (GET /api/admin/sync/limits). */
export interface ManuscriptLimits {
  maxBlocks: number
  maxBlocksPerChunk: number
  maxTextLength: number
  maxBlockText: number
  maxRunsPerBlock: number
  maxImages: number
  maxImageBytes: number
  maxTotalImageBytes: number
  maxChapters: number
  maxOpenSessions: number
}

/** Limites del archivo comprimido (proteccion contra documentos enormes o "bombas zip"). */
export interface ArchiveLimits {
  maxFileBytes: number
  maxEntryBytes: number
  maxUncompressedBytes: number
  maxEntries: number
}

export const ARCHIVE_LIMITS: ArchiveLimits = {
  maxFileBytes: 100 * 1024 * 1024,
  maxEntryBytes: 200 * 1024 * 1024,
  maxUncompressedBytes: 400 * 1024 * 1024,
  maxEntries: 5000,
}

export interface ExtractedImage {
  sha256: string
  contentType: string
  data: Uint8Array
}

export interface ExtractionResult {
  blocks: ManuscriptBlock[]
  images: ExtractedImage[]
  /** Avisos del documento entero, con cuantas veces aparecen (TRACKED_CHANGES, TEXT_BOX_SKIPPED...). */
  warnings: Record<string, number>
  textLength: number
}

export type ExtractPhase = 'unzip' | 'styles' | 'document' | 'images'

export interface ExtractProgress {
  phase: ExtractPhase
  done: number
  total: number
}

/** Error de extraccion con un codigo para mostrar (sync.extract.errors.<code>). */
export class ExtractError extends Error {
  constructor(
    readonly code: string,
    readonly detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'ExtractError'
  }
}

export const EXTRACTOR_VERSION = 'docx-1'
