import { Unzip, UnzipInflate, UnzipPassThrough } from 'fflate'
import { SaxesParser } from 'saxes'
import {
  ARCHIVE_LIMITS,
  type ArchiveLimits,
  ExtractError,
  type ExtractedImage,
  type ExtractionResult,
  type ExtractProgress,
  type ListInfo,
  type ManuscriptBlock,
  type ManuscriptLimits,
  type ManuscriptRun,
} from './manuscript'

/**
 * Extrae el manuscrito intermedio de un DOCX (Word, Google Docs, LibreOffice). Funciona sin DOM (en un Web Worker):
 * descomprime solo lo necesario contando bytes (un archivo que miente sobre su tamaño se corta) y recorre el XML en
 * streaming. Conserva lo que el editor del sitio puede mostrar (parrafos, negrita, cursiva, subrayado, tachado,
 * alineacion, citas, listas, imagenes) y la informacion que sirve para reconocer capitulos (estilos, niveles de
 * esquema, tamaño de letra, saltos de pagina). Lo demas se descarta con un aviso.
 */

export interface ExtractOptions {
  limits: ManuscriptLimits
  archive?: ArchiveLimits
  onProgress?: (progress: ExtractProgress) => void
  signal?: AbortSignal
  /**
   * Convierte una imagen que el sitio no admite (o demasiado grande) a WebP o JPEG. En el navegador usa
   * OffscreenCanvas; null si no se puede.
   */
  convertImage?: (data: Uint8Array, maxBytes: number) => Promise<{ data: Uint8Array; contentType: string } | null>
}

/** Marcador de Word con el id de un capitulo: ca-<uuid> o ca_<uuid sin guiones> (Word no admite guiones). */
export const ANCHOR = /^ca[-_]([0-9a-f]{8})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{12})$/i
/**
 * Lo que se descarta con todo su contenido (cuadros de texto, alternativas, borrados) y las ecuaciones. docx-markers
 * cuenta los parrafos igual, saltando lo mismo.
 */
export const SKIPPED_CONTAINERS = new Set(['w:txbxContent', 'mc:Fallback', 'w:del', 'w:moveFrom'])
export const SKIPPED_ELEMENTS = new Set(['m:oMath'])
const SLICE = 256 * 1024
const QUOTE_STYLE = /quote|cita/i
const QUOTE_INDENT = 567 // twips (1 cm)

// ------------------------------------------------------------------------------------------------- zip

function readArchive(data: Uint8Array, archive: ArchiveLimits): Map<string, Uint8Array> {
  if (data.length > archive.maxFileBytes) throw new ExtractError('FILE_TOO_LARGE')
  if (data.length < 4 || data[0] !== 0x50 || data[1] !== 0x4b) throw new ExtractError('NOT_DOCX')
  const wanted = (name: string) =>
    name === 'word/document.xml' ||
    name === 'word/styles.xml' ||
    name === 'word/numbering.xml' ||
    name === 'word/_rels/document.xml.rels' ||
    name.startsWith('word/media/')
  const files = new Map<string, Uint8Array>()
  let total = 0
  let entries = 0
  let failure: ExtractError | null = null
  const unzip = new Unzip((file) => {
    entries++
    if (entries > archive.maxEntries) failure ??= new ExtractError('ARCHIVE_TOO_LARGE', 'entries')
    if (failure || !wanted(file.name)) return
    if (file.originalSize !== undefined && file.originalSize > archive.maxEntryBytes) {
      failure = new ExtractError('ARCHIVE_TOO_LARGE', file.name)
      return
    }
    const chunks: Uint8Array[] = []
    let size = 0
    file.ondata = (err, chunk, final) => {
      if (failure) return
      if (err) {
        failure = new ExtractError('NOT_DOCX', err.message)
        return
      }
      size += chunk.length
      total += chunk.length
      if (size > archive.maxEntryBytes || total > archive.maxUncompressedBytes) {
        failure = new ExtractError('ARCHIVE_TOO_LARGE', file.name)
        file.terminate()
        return
      }
      chunks.push(chunk)
      if (final) files.set(file.name, concat(chunks, size))
    }
    file.start()
  })
  unzip.register(UnzipInflate)
  unzip.register(UnzipPassThrough)
  try {
    unzip.push(data, true)
  } catch (e) {
    throw failure ?? new ExtractError('NOT_DOCX', (e as Error).message)
  }
  if (failure) throw failure
  if (!files.has('word/document.xml')) throw new ExtractError('NOT_DOCX', 'word/document.xml')
  return files
}

function concat(chunks: Uint8Array[], size: number): Uint8Array {
  if (chunks.length === 1) return chunks[0] as Uint8Array
  const out = new Uint8Array(size)
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.length
  }
  return out
}

const decoder = new TextDecoder('utf-8')

/** Recorre un XML en trozos (para informar del avance y poder cancelar). */
function parseXml(
  data: Uint8Array,
  handlers: {
    open: (name: string, attrs: Record<string, string>) => void
    close: (name: string) => void
    text?: (text: string) => void
  },
  progress?: (done: number, total: number) => void,
  signal?: AbortSignal,
) {
  const parser = new SaxesParser({ xmlns: false, position: false })
  parser.on('opentag', (tag) => handlers.open(tag.name, tag.attributes as Record<string, string>))
  parser.on('closetag', (tag) => handlers.close(tag.name))
  if (handlers.text) parser.on('text', handlers.text)
  parser.on('error', (e) => {
    throw new ExtractError('NOT_DOCX', e.message)
  })
  const text = decoder.decode(data)
  for (let at = 0; at < text.length; at += SLICE) {
    if (signal?.aborted) throw new ExtractError('CANCELLED')
    parser.write(text.slice(at, at + SLICE))
    progress?.(Math.min(text.length, at + SLICE), text.length)
  }
  parser.close()
}

function onOff(attrs: Record<string, string>): boolean {
  const v = attrs['w:val']
  return v === undefined || !(v === '0' || v === 'false' || v === 'off' || v === 'none')
}

// ---------------------------------------------------------------------------------------------- estilos

interface RunProps {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  size?: number
  hidden?: boolean
}

interface ParaProps {
  outlineLevel?: number
  align?: string
  pageBreakBefore?: boolean
  indLeft?: number
  indRight?: number
  numId?: string
  ilvl?: number
}

interface Style {
  id: string
  type: string
  name: string | null
  basedOn: string | null
  para: ParaProps
  run: RunProps
}

interface Styles {
  byId: Map<string, Style>
  defaultParagraph: string | null
  defaultRun: RunProps
}

/** Lee rPr y pPr (de estilos y del documento) en los objetos que se le pasan. */
function propsReader() {
  return {
    run(name: string, attrs: Record<string, string>, run: RunProps) {
      switch (name) {
        case 'w:b':
          run.bold = onOff(attrs)
          break
        case 'w:i':
          run.italic = onOff(attrs)
          break
        case 'w:u':
          run.underline = attrs['w:val'] !== 'none'
          break
        case 'w:strike':
        case 'w:dstrike':
          run.strike = onOff(attrs)
          break
        case 'w:sz': {
          const n = Number(attrs['w:val'])
          if (Number.isFinite(n) && n > 0) run.size = n
          break
        }
        case 'w:vanish':
          run.hidden = onOff(attrs)
          break
      }
    },
    para(name: string, attrs: Record<string, string>, para: ParaProps) {
      switch (name) {
        case 'w:outlineLvl': {
          const n = Number(attrs['w:val'])
          if (Number.isInteger(n) && n >= 0 && n <= 8) para.outlineLevel = n
          break
        }
        case 'w:jc':
          para.align = attrs['w:val']
          break
        case 'w:pageBreakBefore':
          para.pageBreakBefore = onOff(attrs)
          break
        case 'w:ind': {
          const left = Number(attrs['w:left'] ?? attrs['w:start'])
          const right = Number(attrs['w:right'] ?? attrs['w:end'])
          if (Number.isFinite(left)) para.indLeft = left
          if (Number.isFinite(right)) para.indRight = right
          break
        }
        case 'w:numId':
          para.numId = attrs['w:val']
          break
        case 'w:ilvl': {
          const n = Number(attrs['w:val'])
          if (Number.isInteger(n)) para.ilvl = n
          break
        }
      }
    },
  }
}

function readStyles(data: Uint8Array | undefined): Styles {
  const styles: Styles = { byId: new Map(), defaultParagraph: null, defaultRun: {} }
  if (!data) return styles
  const reader = propsReader()
  let current: Style | null = null
  let inDefaults = false
  let inRPr = false
  let inPPr = false
  parseXml(data, {
    open(name, attrs) {
      if (name === 'w:docDefaults') inDefaults = true
      else if (name === 'w:style') {
        current = {
          id: attrs['w:styleId'] ?? '',
          type: attrs['w:type'] ?? 'paragraph',
          name: null,
          basedOn: null,
          para: {},
          run: {},
        }
        if (current.type === 'paragraph' && onOff({ 'w:val': attrs['w:default'] ?? '0' })) {
          styles.defaultParagraph = current.id
        }
      } else if (name === 'w:rPr') inRPr = true
      else if (name === 'w:pPr') inPPr = true
      else if (current && name === 'w:name') current.name = attrs['w:val'] ?? null
      else if (current && name === 'w:basedOn') current.basedOn = attrs['w:val'] ?? null
      else if (inRPr) reader.run(name, attrs, current ? current.run : inDefaults ? styles.defaultRun : {})
      else if (inPPr && current) reader.para(name, attrs, current.para)
    },
    close(name) {
      if (name === 'w:docDefaults') inDefaults = false
      else if (name === 'w:style' && current) {
        styles.byId.set(current.id, current)
        current = null
      } else if (name === 'w:rPr') inRPr = false
      else if (name === 'w:pPr') inPPr = false
    },
  })
  return styles
}

/** Cadena de estilos (del mas general al mas concreto), sin ciclos. */
function chain(styles: Styles, id: string | null): Style[] {
  const result: Style[] = []
  const seen = new Set<string>()
  let at = id ? styles.byId.get(id) : undefined
  while (at && !seen.has(at.id) && result.length < 20) {
    seen.add(at.id)
    result.unshift(at)
    at = at.basedOn ? styles.byId.get(at.basedOn) : undefined
  }
  return result
}

/** "heading 2" / "Título 2" -> nivel 1 (si el estilo no lo trae). */
function headingLevelFromName(name: string | null): number | undefined {
  const m = name ? /^(heading|t[ií]tulo)\s*([1-9])$/i.exec(name.trim()) : null
  return m ? Number(m[2]) - 1 : undefined
}

// --------------------------------------------------------------------------------------------- numeracion

interface Numbering {
  /** numId -> nivel -> formato e inicio */
  levels: Map<string, Map<number, { format: string; start: number | null }>>
}

function readNumbering(data: Uint8Array | undefined): Numbering {
  const abstract = new Map<string, Map<number, { format: string; start: number | null }>>()
  const nums = new Map<string, string>()
  if (data) {
    let currentAbstract: string | null = null
    let currentNum: string | null = null
    let level: { ilvl: number; format: string; start: number | null } | null = null
    parseXml(data, {
      open(name, attrs) {
        if (name === 'w:abstractNum') {
          currentAbstract = attrs['w:abstractNumId'] ?? null
          if (currentAbstract) abstract.set(currentAbstract, new Map())
        } else if (name === 'w:lvl' && currentAbstract) {
          level = { ilvl: Number(attrs['w:ilvl'] ?? 0), format: 'decimal', start: null }
        } else if (name === 'w:numFmt' && level) level.format = attrs['w:val'] ?? 'decimal'
        else if (name === 'w:start' && level) level.start = Number(attrs['w:val'] ?? 1)
        else if (name === 'w:num') currentNum = attrs['w:numId'] ?? null
        else if (name === 'w:abstractNumId' && currentNum) nums.set(currentNum, attrs['w:val'] ?? '')
      },
      close(name) {
        if (name === 'w:lvl' && level && currentAbstract) {
          abstract.get(currentAbstract)?.set(level.ilvl, { format: level.format, start: level.start })
          level = null
        } else if (name === 'w:abstractNum') currentAbstract = null
        else if (name === 'w:num') currentNum = null
      },
    })
  }
  const levels = new Map<string, Map<number, { format: string; start: number | null }>>()
  nums.forEach((abs, num) => {
    const l = abstract.get(abs)
    if (l) levels.set(num, l)
  })
  return { levels }
}

function readRelationships(data: Uint8Array | undefined): Map<string, { target: string; external: boolean }> {
  const rels = new Map<string, { target: string; external: boolean }>()
  if (!data) return rels
  parseXml(data, {
    open(name, attrs) {
      if (name === 'Relationship' && attrs.Id && attrs.Target) {
        rels.set(attrs.Id, { target: attrs.Target, external: attrs.TargetMode === 'External' })
      }
    },
    close() {},
  })
  return rels
}

// ---------------------------------------------------------------------------------------------- imagenes

async function sha256(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data as Uint8Array<ArrayBuffer>)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Mismo criterio que ImageFormat del back: por los primeros bytes. */
export function detectImageType(b: Uint8Array): string | null {
  if (b.length < 12) return null
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a) {
    return 'image/png'
  }
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) {
    return 'image/webp'
  }
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif'
  return null
}

function resolvePath(target: string): string {
  const parts = ('word/' + target.replace(/^\/+/, '').replace(/^word\//, '')).split('/')
  const out: string[] = []
  for (const p of parts) {
    if (p === '..') out.pop()
    else if (p !== '.' && p !== '') out.push(p)
  }
  return out.join('/')
}

// --------------------------------------------------------------------------------------------- documento

interface RunState {
  props: RunProps
  styleId: string | null
}

interface Segment {
  runs: ManuscriptRun[]
  pageBreakBefore: boolean
}

interface ParagraphState {
  props: ParaProps
  styleId: string | null
  segments: Segment[]
  /** Imagenes en orden, entre los segmentos: se emite cada una despues del segmento en el que aparece. */
  images: { afterSegment: number; rId: string; alt: string | null }[]
  anchor: string | null
  warnings: Set<string>
  pageBreakBefore: boolean
  /** Orden del parrafo entre los de word/document.xml que se leen (para poner marcadores: docx-markers). */
  index: number
}

/** Bloque aun sin imagen resuelta (las huellas se calculan al final). */
type PendingBlock = Omit<ManuscriptBlock, 'seq'> & { imageRef?: string; paragraph: number }

export async function extractDocx(input: Uint8Array, options: ExtractOptions): Promise<ExtractionResult> {
  const { limits, onProgress, signal } = options
  const archive = options.archive ?? ARCHIVE_LIMITS
  onProgress?.({ phase: 'unzip', done: 0, total: 1 })
  const files = readArchive(input, archive)
  onProgress?.({ phase: 'unzip', done: 1, total: 1 })
  if (signal?.aborted) throw new ExtractError('CANCELLED')

  onProgress?.({ phase: 'styles', done: 0, total: 1 })
  const styles = readStyles(files.get('word/styles.xml'))
  const numbering = readNumbering(files.get('word/numbering.xml'))
  const rels = readRelationships(files.get('word/_rels/document.xml.rels'))
  onProgress?.({ phase: 'styles', done: 1, total: 1 })

  const baseSize =
    chain(styles, styles.defaultParagraph).reduce<number | undefined>((s, st) => st.run.size ?? s, undefined) ??
    styles.defaultRun.size ??
    22
  const docWarnings: Record<string, number> = {}
  const warn = (code: string) => {
    docWarnings[code] = (docWarnings[code] ?? 0) + 1
  }

  const pending: PendingBlock[] = []
  let textLength = 0
  const reader = propsReader()

  // Estado del recorrido
  let paragraph: ParagraphState | null = null
  let run: RunState | null = null
  let inPPr = false
  let inRPr = false
  let inText = false
  let skipDepth = 0 // dentro de algo que se descarta (cuadros de texto, alternativas, borrados, notas)
  let tableDepth = 0
  let tableFirst = false
  let pendingPageBreak = false
  let pendingAlt: string | null = null
  let fieldDepth = 0
  let inFieldCode = false
  let paragraphCount = 0

  const skipTags = SKIPPED_CONTAINERS

  const startParagraph = () => {
    paragraph = {
      props: {},
      styleId: null,
      segments: [{ runs: [], pageBreakBefore: false }],
      images: [],
      anchor: null,
      warnings: new Set(),
      pageBreakBefore: pendingPageBreak,
      index: paragraphCount++,
    }
    pendingPageBreak = false
    if (tableDepth > 0 && tableFirst) {
      paragraph.warnings.add('TABLE_FLATTENED')
      tableFirst = false
    }
  }

  const currentSegment = (p: ParagraphState) => p.segments[p.segments.length - 1] as Segment

  const effectiveRun = (p: ParagraphState, r: RunState): RunProps => {
    const result: RunProps = { ...styles.defaultRun }
    for (const st of chain(styles, p.styleId ?? styles.defaultParagraph)) Object.assign(result, st.run)
    for (const st of chain(styles, r.styleId)) Object.assign(result, st.run)
    Object.assign(result, r.props)
    return result
  }

  const addText = (text: string) => {
    if (!paragraph || !run) return
    const props = effectiveRun(paragraph, run)
    if (props.hidden) return
    const segment = currentSegment(paragraph)
    const last = segment.runs[segment.runs.length - 1]
    const next: ManuscriptRun = {
      text,
      bold: !!props.bold,
      italic: !!props.italic,
      underline: !!props.underline,
      strike: !!props.strike,
    }
    if (
      last &&
      last.bold === next.bold &&
      last.italic === next.italic &&
      last.underline === next.underline &&
      last.strike === next.strike
    ) {
      last.text += text
    } else {
      segment.runs.push(next)
    }
    if (props.size) maxSize = Math.max(maxSize, props.size)
  }
  let maxSize = 0

  const finishParagraph = () => {
    const p = paragraph as ParagraphState | null
    paragraph = null
    if (!p) return
    const chainStyles = chain(styles, p.styleId ?? styles.defaultParagraph)
    const para: ParaProps = {}
    for (const st of chainStyles) Object.assign(para, st.para)
    Object.assign(para, p.props)
    const style = chainStyles[chainStyles.length - 1]
    const styleName = style?.name ?? null
    const outline = para.outlineLevel ?? headingLevelFromName(styleName) ?? null
    const align =
      para.align === 'center'
        ? 'center'
        : para.align === 'right' || para.align === 'end'
          ? 'right'
          : para.align === 'both' || para.align === 'distribute'
            ? 'justify'
            : para.align === 'left' || para.align === 'start'
              ? 'left'
              : null
    const quote =
      outline === null &&
      ((styleName !== null && QUOTE_STYLE.test(styleName)) ||
        ((para.indLeft ?? 0) >= QUOTE_INDENT && (para.indRight ?? 0) >= QUOTE_INDENT))
    let list: ListInfo | null = null
    if (para.numId && para.numId !== '0') {
      if (outline !== null) {
        p.warnings.add('AUTO_NUMBERED_HEADING')
      } else {
        const level = para.ilvl ?? 0
        const info = numbering.levels.get(para.numId)?.get(level)
        const ordered = !!info && info.format !== 'bullet' && info.format !== 'none'
        list = { ordered, level: Math.min(8, Math.max(0, level)), start: ordered ? (info?.start ?? 1) : null }
      }
    }
    const relativeSize = maxSize > 0 ? Math.round((maxSize / baseSize) * 100) / 100 : null
    maxSize = 0
    let pageBreak = p.pageBreakBefore || !!para.pageBreakBefore
    let first = true
    p.segments.forEach((segment, index) => {
      const text = segment.runs.map((r) => r.text).join('')
      if (segment.pageBreakBefore) pageBreak = true
      if (text.trim() !== '') {
        pending.push({
          type: list ? 'LIST_ITEM' : 'PARAGRAPH',
          runs: segment.runs,
          styleId: p.styleId,
          styleName,
          outlineLevel: outline,
          align,
          relativeSize: relativeSize !== null && relativeSize > 0 && relativeSize <= 20 ? relativeSize : null,
          pageBreakBefore: pageBreak,
          quote,
          list,
          imageSha256: null,
          imageAlt: null,
          page: null,
          anchor: first ? p.anchor : null,
          warnings: first ? [...p.warnings] : [],
          paragraph: p.index,
        })
        textLength += text.length
        pageBreak = false
        first = false
      }
      for (const image of p.images.filter((i) => i.afterSegment === index)) {
        pending.push({
          type: 'IMAGE',
          runs: [],
          styleId: null,
          styleName: null,
          outlineLevel: null,
          align: null,
          relativeSize: null,
          pageBreakBefore: pageBreak,
          quote: false,
          list: null,
          imageSha256: null,
          imageAlt: image.alt,
          page: null,
          anchor: null,
          warnings: [],
          imageRef: image.rId,
          paragraph: p.index,
        })
        pageBreak = false
      }
    })
    if (pageBreak) pendingPageBreak = true
    if (pending.length > limits.maxBlocks) throw new ExtractError('TOO_MANY_BLOCKS')
    if (textLength > limits.maxTextLength) throw new ExtractError('TOO_MUCH_TEXT')
  }

  parseXml(
    files.get('word/document.xml') as Uint8Array,
    {
      open(name, attrs) {
        if (skipDepth > 0 || skipTags.has(name)) {
          if (skipTags.has(name)) {
            if (name === 'w:txbxContent') warn('TEXT_BOX_SKIPPED')
            if (name === 'w:del' || name === 'w:moveFrom') warn('TRACKED_CHANGES')
          }
          skipDepth++
          return
        }
        switch (name) {
          case 'w:tbl':
            if (tableDepth === 0) tableFirst = true
            tableDepth++
            return
          case 'w:p':
            startParagraph()
            return
          case 'w:pPr':
            inPPr = true
            return
          case 'w:rPr':
            inRPr = true
            return
          case 'w:r':
            run = { props: {}, styleId: null }
            return
          case 'w:t':
            inText = !inFieldCode
            return
          case 'w:instrText':
            return
          case 'w:fldChar': {
            const type = attrs['w:fldCharType']
            if (type === 'begin') {
              fieldDepth++
              inFieldCode = true
            } else if (type === 'separate') inFieldCode = false
            else if (type === 'end') {
              fieldDepth = Math.max(0, fieldDepth - 1)
              inFieldCode = false
            }
            return
          }
          case 'w:tab':
            if (!inPPr && run) addText('\t')
            return
          case 'w:br':
          case 'w:cr':
            if (!paragraph) return
            if (attrs['w:type'] === 'page') {
              const p = paragraph as ParagraphState
              const segment = currentSegment(p)
              if (segment.runs.length === 0 && p.segments.length === 1 && p.images.length === 0) {
                p.pageBreakBefore = true
              } else {
                p.segments.push({ runs: [], pageBreakBefore: true })
              }
            } else if (attrs['w:type'] !== 'column') addText('\n')
            return
          case 'w:noBreakHyphen':
            addText('-')
            return
          case 'w:hyperlink':
            if (paragraph) (paragraph as ParagraphState).warnings.add('LINK_REMOVED')
            return
          case 'w:footnoteReference':
          case 'w:endnoteReference':
            if (paragraph) (paragraph as ParagraphState).warnings.add('NOTE_SKIPPED')
            return
          case 'w:ins':
            warn('TRACKED_CHANGES')
            return
          case 'w:bookmarkStart': {
            const m = ANCHOR.exec(attrs['w:name'] ?? '')
            if (m && paragraph && !(paragraph as ParagraphState).anchor) {
              ;(paragraph as ParagraphState).anchor = `ca-${m[1]}-${m[2]}-${m[3]}-${m[4]}-${m[5]}`.toLowerCase()
            }
            return
          }
          case 'w:pStyle':
            if (inPPr && paragraph) (paragraph as ParagraphState).styleId = attrs['w:val'] ?? null
            return
          case 'w:rStyle':
            if (inRPr && run) run.styleId = attrs['w:val'] ?? null
            return
          case 'w:sectPr':
            // Fin de seccion: lo siguiente empieza en una pagina nueva.
            pendingPageBreak = true
            return
          case 'wp:docPr':
            pendingAlt = (attrs.descr || attrs.title || '').trim() || null
            return
          case 'a:blip':
          case 'v:imagedata': {
            const rId = attrs['r:embed'] ?? attrs['r:id']
            if (rId && paragraph) {
              const p = paragraph as ParagraphState
              p.images.push({ afterSegment: p.segments.length - 1, rId, alt: pendingAlt })
              // El texto que siga va en un segmento nuevo (despues de la imagen).
              p.segments.push({ runs: [], pageBreakBefore: false })
            }
            pendingAlt = null
            return
          }
          case 'm:oMath':
            if (paragraph) (paragraph as ParagraphState).warnings.add('EQUATION_SKIPPED')
            skipDepth++
            return
        }
        if (inRPr && run) reader.run(name, attrs, run.props)
        else if (inPPr && paragraph && name !== 'w:rPr') reader.para(name, attrs, (paragraph as ParagraphState).props)
      },
      close(name) {
        if (skipDepth > 0) {
          skipDepth--
          return
        }
        switch (name) {
          case 'w:tbl':
            tableDepth = Math.max(0, tableDepth - 1)
            return
          case 'w:p':
            finishParagraph()
            return
          case 'w:pPr':
            inPPr = false
            return
          case 'w:rPr':
            inRPr = false
            return
          case 'w:r':
            run = null
            return
          case 'w:t':
            inText = false
            return
        }
      },
      text(text) {
        if (inText && skipDepth === 0) addText(text)
      },
    },
    (done, total) => onProgress?.({ phase: 'document', done, total }),
    signal,
  )

  // Imagenes: huellas, formatos admitidos y limites.
  const images = new Map<string, ExtractedImage>()
  const byRef = new Map<string, string | null>()
  const refs = [...new Set(pending.filter((b) => b.imageRef).map((b) => b.imageRef as string))]
  let totalImageBytes = 0
  for (let i = 0; i < refs.length; i++) {
    if (signal?.aborted) throw new ExtractError('CANCELLED')
    onProgress?.({ phase: 'images', done: i, total: refs.length })
    const ref = refs[i] as string
    const rel = rels.get(ref)
    const data = rel && !rel.external ? files.get(resolvePath(rel.target)) : undefined
    if (!data) {
      byRef.set(ref, null)
      warn(rel?.external ? 'IMAGE_EXTERNAL' : 'IMAGE_MISSING')
      continue
    }
    let bytes = data
    let type = detectImageType(data)
    if (!type || data.length > limits.maxImageBytes) {
      const converted = options.convertImage ? await options.convertImage(data, limits.maxImageBytes) : null
      if (converted && detectImageType(converted.data) && converted.data.length <= limits.maxImageBytes) {
        bytes = converted.data
        type = converted.contentType
        warn('IMAGE_CONVERTED')
      } else {
        byRef.set(ref, null)
        warn(type ? 'IMAGE_TOO_LARGE' : 'IMAGE_UNSUPPORTED')
        continue
      }
    }
    const hash = await sha256(bytes)
    byRef.set(ref, hash)
    if (!images.has(hash)) {
      totalImageBytes += bytes.length
      if (images.size + 1 > limits.maxImages || totalImageBytes > limits.maxTotalImageBytes) {
        throw new ExtractError('TOO_MANY_IMAGES')
      }
      images.set(hash, { sha256: hash, contentType: type as string, data: bytes })
    }
  }
  onProgress?.({ phase: 'images', done: refs.length, total: refs.length })

  const blocks: ManuscriptBlock[] = []
  const paragraphs: number[] = []
  let carryBreak = false
  for (const block of pending) {
    const { imageRef, paragraph, ...rest } = block
    if (imageRef !== undefined) {
      const hash = byRef.get(imageRef)
      if (!hash) {
        carryBreak ||= rest.pageBreakBefore
        continue
      }
      rest.imageSha256 = hash
    }
    if (rest.runs.length > limits.maxRunsPerBlock) throw new ExtractError('BLOCK_TOO_COMPLEX', String(blocks.length))
    const length = rest.runs.reduce((n, r) => n + r.text.length, 0)
    if (length > limits.maxBlockText) throw new ExtractError('BLOCK_TOO_LONG', String(blocks.length))
    if (carryBreak) {
      rest.pageBreakBefore = true
      carryBreak = false
    }
    paragraphs.push(paragraph)
    blocks.push({ seq: blocks.length, ...rest })
  }
  if (blocks.length === 0) throw new ExtractError('EMPTY_DOCUMENT')
  return { blocks, images: [...images.values()], warnings: docWarnings, textLength, paragraphs }
}
