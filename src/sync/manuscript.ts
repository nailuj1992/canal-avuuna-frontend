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
  /** Paginas de un PDF (los back anteriores no lo envian). */
  maxPages?: number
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
  /**
   * Solo DOCX: para cada bloque, el orden de su parrafo en word/document.xml (para poner marcadores). Nunca se envia
   * al servidor.
   */
  paragraphs?: number[]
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

export type ManuscriptFormat = 'DOCX' | 'PDF'

/** Version del extractor de cada formato (el back la guarda con la sesion). */
export const EXTRACTOR_VERSIONS: Record<ManuscriptFormat, string> = { DOCX: 'docx-1', PDF: 'pdf-1' }

/** Formato por los primeros bytes (no por la extension): ZIP para DOCX, "%PDF-" para PDF. */
export function detectFormat(head: Uint8Array): ManuscriptFormat | null {
  if (head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04) return 'DOCX'
  const start = new TextDecoder('latin1').decode(head.subarray(0, 1024))
  return start.includes('%PDF-') ? 'PDF' : null
}
