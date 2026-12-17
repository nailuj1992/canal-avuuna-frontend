import {
  ExtractError,
  type ExtractedImage,
  type ExtractionResult,
  type ExtractProgress,
  type ManuscriptBlock,
  type ManuscriptLimits,
  type ManuscriptRun,
} from './manuscript'

/**
 * Convierte las paginas de un PDF (texto con su posicion, imagenes y el indice de marcadores) al manuscrito intermedio.
 * Un PDF no tiene parrafos ni estilos: se reconstruyen por la geometria (lineas, espacios entre lineas, sangrias,
 * tamaño de letra) y los encabezados se reconocen por el indice del PDF y por el tamaño de letra. Las cabeceras y pies
 * repetidos (titulo del libro, numeros de pagina) se descartan.
 *
 * La lectura del PDF en si (pdf.js) esta en pdf-source.ts: aqui solo hay geometria, para poder probarla sin pdf.js.
 */

/** Un trozo de texto de una pagina, en puntos, con el origen abajo a la izquierda (como en el PDF). */
export interface PdfTextItem {
  str: string
  x: number
  /** Linea base. */
  y: number
  width: number
  /** Tamaño de letra efectivo. */
  size: number
  bold: boolean
  italic: boolean
}

export interface PdfImageItem {
  x: number
  /** Borde inferior. */
  y: number
  width: number
  height: number
  /** Bytes de la imagen (PNG, JPEG o WebP); null si no se puede convertir. */
  encode: () => Promise<{ data: Uint8Array; contentType: string } | null>
}

export interface PdfPage {
  number: number
  width: number
  height: number
  items: PdfTextItem[]
  images: PdfImageItem[]
  /** Texto girado que se omitio. */
  rotatedItems: number
}

/** Entrada del indice (marcadores) del PDF. {@code y}: altura del destino en la pagina, si se conoce. */
export interface PdfOutlineEntry {
  page: number
  y: number | null
  title: string
  depth: number
}

export interface PdfSource {
  numPages: number
  outline(): Promise<PdfOutlineEntry[]>
  page(number: number): Promise<PdfPage>
  destroy(): Promise<void>
}

export interface PdfExtractOptions {
  limits: ManuscriptLimits
  onProgress?: (progress: ExtractProgress) => void
  signal?: AbortSignal
  /** Paginas como maximo (si el back no lo indica). */
  maxPages?: number
}

export const DEFAULT_MAX_PAGES = 3000
/** Imagenes mas pequeñas (en puntos) son adornos: se omiten. */
const MIN_IMAGE_SIDE = 24
/** Una imagen que cubre casi toda una pagina sin texto es una pagina escaneada. */
const SCANNED_COVER = 0.8
const SENTENCE_END = /[.!?…:;»"”)\]]$/
const HYPHENATED = /[\p{L}]-$/u
const ROMAN = /^[ivxlcdm]+$/i

interface Line {
  page: number
  y: number
  x: number
  right: number
  size: number
  runs: ManuscriptRun[]
  text: string
  /** Primera o ultima linea de su pagina (candidata a cabecera o pie). */
  edge: boolean
  outline: number | null
  outlineTitle: string | null
}

interface PageLines {
  number: number
  height: number
  lines: Line[]
  images: PdfImageItem[]
  scanned: boolean
}

interface Layout {
  bodySize: number
  lineSpacing: number
  left: number
  right: number
}

// ------------------------------------------------------------------------------------------------------- lineas

/** Une los trozos de texto que comparten linea base, de izquierda a derecha. */
export function buildLines(page: PdfPage): Line[] {
  const items = page.items
    .filter((i) => i.str !== '' && Number.isFinite(i.x) && Number.isFinite(i.y) && i.size > 0)
    .sort((a, b) => b.y - a.y || a.x - b.x)
  const groups: PdfTextItem[][] = []
  for (const item of items) {
    const last = groups[groups.length - 1]
    const ref = last?.[0]
    if (last && ref && Math.abs(ref.y - item.y) <= 0.35 * Math.min(ref.size, item.size)) last.push(item)
    else groups.push([item])
  }
  const lines: Line[] = []
  for (const group of groups) {
    group.sort((a, b) => a.x - b.x)
    const runs: ManuscriptRun[] = []
    let text = ''
    let prevEnd: number | null = null
    let size = 0
    let weight = 0
    for (const item of group) {
      let str = item.str
      if (prevEnd !== null && item.x - prevEnd > 0.15 * item.size && !/\s$/.test(text) && !/^\s/.test(str)) {
        str = ' ' + str
      }
      prevEnd = item.x + item.width
      const chars = item.str.trim().length
      size += item.size * chars
      weight += chars
      text += str
      const last = runs[runs.length - 1]
      if (last && last.bold === item.bold && last.italic === item.italic) last.text += str
      else runs.push({ text: str, bold: item.bold, italic: item.italic, underline: false, strike: false })
    }
    const trimmed = text.replace(/\s+/g, ' ').trim()
    if (trimmed === '') continue
    const first = group[0] as PdfTextItem
    lines.push({
      page: page.number,
      y: first.y,
      x: first.x,
      right: Math.max(...group.map((i) => i.x + i.width)),
      size: weight > 0 ? size / weight : first.size,
      runs: tidyRuns(runs),
      text: trimmed,
      edge: false,
      outline: null,
      outlineTitle: null,
    })
  }
  const firstLine = lines[0]
  const lastLine = lines[lines.length - 1]
  if (firstLine) firstLine.edge = true
  if (lastLine) lastLine.edge = true
  return lines
}

/** Espacios repetidos colapsados y sin espacios en los extremos de la linea. */
function tidyRuns(runs: ManuscriptRun[]): ManuscriptRun[] {
  const out = runs.map((r) => ({ ...r, text: r.text.replace(/\s+/g, ' ') }))
  const first = out[0]
  const last = out[out.length - 1]
  if (first) first.text = first.text.trimStart()
  if (last) last.text = last.text.trimEnd()
  return out.filter((r) => r.text !== '')
}

// ---------------------------------------------------------------------------------------- cabeceras y pies

function edgeKey(text: string): string {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (ROMAN.test(w) ? '#' : w.replace(/\d+/g, '#')))
    .join(' ')
}

/**
 * Cabeceras y pies: primeras o ultimas lineas de pagina que se repiten (con los numeros cambiando) a la misma altura
 * en muchas paginas. Devuelve cuantas lineas quito.
 */
export function removeRunningLines(pages: PageLines[]): number {
  const withText = pages.filter((p) => p.lines.length > 0).length
  const needed = Math.max(3, Math.ceil(withText * 0.25))
  const counts = new Map<string, number>()
  const keyOf = (line: Line) => `${edgeKey(line.text)}@${Math.round(line.y / 8)}`
  for (const page of pages) {
    for (const key of new Set(page.lines.filter((l) => l.edge).map(keyOf))) {
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  let removed = 0
  for (const page of pages) {
    const before = page.lines.length
    page.lines = page.lines.filter((l) => !l.edge || (counts.get(keyOf(l)) ?? 0) < needed)
    removed += before - page.lines.length
  }
  return removed
}

// ----------------------------------------------------------------------------------------------- geometria

function mode(values: number[], step: number): number | null {
  const counts = new Map<number, number>()
  let best: number | null = null
  let bestCount = 0
  for (const v of values) {
    const key = Math.round(v / step) * step
    const n = (counts.get(key) ?? 0) + 1
    counts.set(key, n)
    if (n > bestCount) {
      best = key
      bestCount = n
    }
  }
  return best
}

function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? null
}

/** Tamaño de letra del cuerpo, interlineado y margenes del bloque de texto. */
export function measure(pages: PageLines[]): Layout {
  const sizeWeight = new Map<number, number>()
  for (const line of pages.flatMap((p) => p.lines)) {
    const key = Math.round(line.size * 2) / 2
    sizeWeight.set(key, (sizeWeight.get(key) ?? 0) + line.text.length)
  }
  let bodySize = 11
  let best = -1
  for (const [size, weight] of sizeWeight) {
    if (weight > best) {
      best = weight
      bodySize = size
    }
  }
  const isBody = (l: Line) => Math.abs(l.size - bodySize) <= 0.5
  const gaps: number[] = []
  const lefts: number[] = []
  const rights: number[] = []
  for (const page of pages) {
    page.lines.forEach((line, i) => {
      if (!isBody(line)) return
      lefts.push(line.x)
      rights.push(line.right)
      const prev = page.lines[i - 1]
      if (prev && isBody(prev)) {
        const gap = prev.y - line.y
        if (gap > 0 && gap < bodySize * 3) gaps.push(gap)
      }
    })
  }
  // El interlineado es la separacion mas comun entre las mas pequeñas (entre parrafos hay mas espacio, y en un
  // texto con mucho dialogo puede haber mas separaciones entre parrafos que dentro de ellos).
  const normal = gaps.filter((g) => g >= bodySize * 0.9)
  const low = percentile(normal, 0.15)
  const lineSpacing = low === null ? bodySize * 1.25 : (mode(normal.filter((g) => g <= low * 1.15), 0.5) ?? low)
  return {
    bodySize,
    lineSpacing,
    left: mode(lefts, 1) ?? Math.min(...lefts, 72),
    right: percentile(rights, 0.9) ?? 540,
  }
}

// --------------------------------------------------------------------------------------------- encabezados

function normalizeTitle(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u00A0]+/g, ' ')
    .trim()
}

/** Marca las lineas que son entradas del indice del PDF (su nivel es el nivel de esquema del encabezado). */
export function applyOutline(pages: PageLines[], outline: PdfOutlineEntry[]): void {
  const byNumber = new Map(pages.map((p) => [p.number, p]))
  for (const entry of outline) {
    const page = byNumber.get(entry.page)
    const title = normalizeTitle(entry.title)
    if (!page || title === '') continue
    const candidates = page.lines.filter((l) => {
      const text = normalizeTitle(l.text)
      return l.outline === null && (text === title || title.startsWith(text + ' ') || text.startsWith(title))
    })
    const target =
      entry.y === null
        ? candidates[0]
        : candidates.sort((a, b) => Math.abs(a.y - (entry.y as number)) - Math.abs(b.y - (entry.y as number)))[0]
    if (target) {
      target.outline = Math.min(8, Math.max(0, entry.depth))
      target.outlineTitle = title
    }
  }
}

// ----------------------------------------------------------------------------------------------- parrafos

interface Paragraph {
  lines: Line[]
  pageBreakBefore: boolean
}

function isCentered(line: Line, layout: Layout): boolean {
  const width = layout.right - layout.left
  const leftGap = line.x - layout.left
  const rightGap = layout.right - line.right
  return width > 0 && leftGap > 0.08 * width && Math.abs(leftGap - rightGap) < 0.06 * width
}

function isFull(line: Line, layout: Layout): boolean {
  return line.right >= layout.right - 0.12 * (layout.right - layout.left)
}

/** Decide si {@code line} empieza un parrafo nuevo despues de {@code prev}. */
function startsParagraph(prev: Line, line: Line, layout: Layout, samePage: boolean): boolean {
  if (line.outline !== null) return true
  if (prev.outline !== null) {
    // Un encabezado del indice partido en dos lineas sigue siendo el mismo.
    const joined = normalizeTitle(prev.text + ' ' + line.text)
    return !(prev.outlineTitle !== null && prev.outlineTitle.startsWith(joined))
  }
  const ratio = Math.max(prev.size, line.size) / Math.min(prev.size, line.size)
  if (ratio > 1.12) return true
  if (isCentered(prev, layout) !== isCentered(line, layout)) return true
  const indent = 0.8 * layout.bodySize
  if (line.x - layout.left > indent && Math.abs(line.x - prev.x) > indent && !isCentered(line, layout)) return true
  const ended = SENTENCE_END.test(prev.text)
  if (!samePage) return !isFull(prev, layout) || ended
  const gap = prev.y - line.y
  if (gap > layout.lineSpacing * 1.4 || gap < 0) return true
  // Sin espacio entre parrafos ni sangria: una linea corta que cierra una oracion termina el parrafo.
  return ended && !isFull(prev, layout) && !isCentered(prev, layout)
}

/** Lineas en parrafos, en orden de lectura; las paginas que no terminan llenas marcan un salto de pagina. */
export function buildParagraphs(pages: PageLines[], layout: Layout): (Paragraph | PdfImageItem)[] {
  const out: (Paragraph | PdfImageItem)[] = []
  let current: Paragraph | null = null
  let prev: Line | null = null
  let prevPageEndedEarly = false
  let bottom = Infinity
  let top = -Infinity
  for (const page of pages) {
    for (const line of page.lines) {
      bottom = Math.min(bottom, line.y)
      top = Math.max(top, line.y)
    }
  }
  // Una pagina que termina un poco antes (lineas viudas, un parrafo que no cabe) no es un salto: hace falta que quede
  // vacio al menos un cuarto del bloque de texto.
  const earlyEnd = Math.max(layout.lineSpacing * 3, (top - bottom) * 0.25)
  for (const page of pages) {
    const images = page.scanned ? [] : [...page.images].sort((a, b) => b.y - a.y)
    let firstOnPage = true
    for (const line of page.lines) {
      while (images.length > 0 && (images[0] as PdfImageItem).y >= line.y) {
        out.push(images.shift() as PdfImageItem)
        current = null
      }
      const samePage = prev !== null && prev.page === line.page
      const pageBreak = firstOnPage && prevPageEndedEarly
      if (current === null || prev === null || pageBreak || startsParagraph(prev, line, layout, samePage)) {
        current = { lines: [line], pageBreakBefore: pageBreak }
        out.push(current)
      } else {
        current.lines.push(line)
      }
      prev = line
      firstOnPage = false
    }
    for (const image of images) {
      out.push(image)
      current = null
    }
    const last = page.lines[page.lines.length - 1]
    // Pagina sin llenar: lo que sigue empieza en pagina nueva (capitulos, secciones).
    prevPageEndedEarly = last === undefined ? prevPageEndedEarly || page.scanned : last.y - bottom > earlyEnd
  }
  return out
}

/** Texto y formato de un parrafo: las lineas se unen con un espacio (o sin el, si la palabra se corto con guion). */
function paragraphRuns(lines: Line[]): ManuscriptRun[] {
  const runs: ManuscriptRun[] = []
  lines.forEach((line, i) => {
    line.runs.forEach((run, j) => {
      let text = run.text
      if (j === 0 && i > 0) {
        const prev = runs[runs.length - 1]
        if (prev && HYPHENATED.test(prev.text) && /^\p{Ll}/u.test(text)) prev.text = prev.text.slice(0, -1)
        else if (prev) text = ' ' + text
      }
      const last = runs[runs.length - 1]
      if (last && last.bold === run.bold && last.italic === run.italic) last.text += text
      else runs.push({ ...run, text })
    })
  })
  return runs.map((r) => ({ ...r, text: r.text.replace(/\u00AD/g, '') })).filter((r) => r.text !== '')
}

function toBlock(paragraph: Paragraph, layout: Layout): Omit<ManuscriptBlock, 'seq'> {
  const lines = paragraph.lines
  const first = lines[0] as Line
  const size = lines.reduce((n, l) => n + l.size, 0) / lines.length
  const relativeSize = Math.round((size / layout.bodySize) * 100) / 100
  const outline = lines.reduce<number | null>(
    (n, l) => (l.outline === null ? n : n === null ? l.outline : Math.min(n, l.outline)),
    null,
  )
  const bullet = /^[•◦▪‣·]\s+/.exec(first.text)
  const runs = paragraphRuns(lines)
  if (bullet && runs[0]) runs[0] = { ...runs[0], text: runs[0].text.replace(/^[•◦▪‣·]\s+/, '') }
  return {
    type: bullet && outline === null ? 'LIST_ITEM' : 'PARAGRAPH',
    runs: runs.filter((r) => r.text !== ''),
    styleId: null,
    styleName: null,
    outlineLevel: outline,
    align: lines.every((l) => isCentered(l, layout)) ? 'center' : null,
    relativeSize: relativeSize > 0 && relativeSize <= 20 ? relativeSize : null,
    pageBreakBefore: paragraph.pageBreakBefore,
    quote: false,
    list: bullet && outline === null ? { ordered: false, level: 0, start: null } : null,
    imageSha256: null,
    imageAlt: null,
    page: first.page,
    anchor: null,
    warnings: [],
  }
}

// ------------------------------------------------------------------------------------------------- extraer

async function sha256(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data as Uint8Array<ArrayBuffer>)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function detectImageType(b: Uint8Array): string | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length > 12 && String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP') {
    return 'image/webp'
  }
  return null
}

/** Lee todas las paginas (con progreso y cancelacion) y arma el manuscrito. */
export async function extractPdf(source: PdfSource, options: PdfExtractOptions): Promise<ExtractionResult> {
  const { limits, onProgress, signal } = options
  const maxPages = options.maxPages ?? DEFAULT_MAX_PAGES
  const warnings: Record<string, number> = {}
  const warn = (code: string, n = 1) => {
    if (n > 0) warnings[code] = (warnings[code] ?? 0) + n
  }
  if (source.numPages > maxPages) throw new ExtractError('TOO_MANY_PAGES', String(source.numPages))
  if (source.numPages === 0) throw new ExtractError('EMPTY_DOCUMENT')

  const pages: PageLines[] = []
  let textLength = 0
  for (let n = 1; n <= source.numPages; n++) {
    if (signal?.aborted) throw new ExtractError('CANCELLED')
    onProgress?.({ phase: 'document', done: n - 1, total: source.numPages })
    const page = await source.page(n)
    warn('ROTATED_TEXT', page.rotatedItems)
    const lines = buildLines(page)
    const images = page.images.filter((i) => i.width >= MIN_IMAGE_SIDE && i.height >= MIN_IMAGE_SIDE)
    const scanned =
      lines.length === 0 && images.some((i) => i.width * i.height >= SCANNED_COVER * page.width * page.height)
    if (scanned) warn('SCANNED_PAGES')
    textLength += lines.reduce((sum, l) => sum + l.text.length, 0)
    if (textLength > limits.maxTextLength) throw new ExtractError('TOO_MUCH_TEXT')
    pages.push({ number: n, height: page.height, lines, images, scanned })
  }
  onProgress?.({ phase: 'document', done: source.numPages, total: source.numPages })
  if (textLength === 0) throw new ExtractError(pages.some((p) => p.scanned) ? 'PDF_SCANNED' : 'EMPTY_DOCUMENT')

  warn('RUNNING_LINES_REMOVED', removeRunningLines(pages))
  try {
    applyOutline(pages, await source.outline())
  } catch {
    // Un indice danado no impide leer el texto: los encabezados se reconocen por su forma.
    warn('OUTLINE_UNREADABLE')
  }
  const layout = measure(pages)
  const parts = buildParagraphs(pages, layout)

  // Imagenes: bytes, huellas y limites.
  const images = new Map<string, ExtractedImage>()
  const imageParts = parts.filter((p): p is PdfImageItem => !('lines' in p))
  const hashes = new Map<PdfImageItem, string | null>()
  let totalImageBytes = 0
  for (let i = 0; i < imageParts.length; i++) {
    if (signal?.aborted) throw new ExtractError('CANCELLED')
    onProgress?.({ phase: 'images', done: i, total: imageParts.length })
    const part = imageParts[i] as PdfImageItem
    const encoded = await part.encode().catch(() => null)
    const type = encoded ? detectImageType(encoded.data) : null
    if (!encoded || !type) {
      warn('IMAGE_UNSUPPORTED')
      hashes.set(part, null)
      continue
    }
    if (encoded.data.length > limits.maxImageBytes) {
      warn('IMAGE_TOO_LARGE')
      hashes.set(part, null)
      continue
    }
    const hash = await sha256(encoded.data)
    hashes.set(part, hash)
    if (!images.has(hash)) {
      totalImageBytes += encoded.data.length
      if (images.size + 1 > limits.maxImages || totalImageBytes > limits.maxTotalImageBytes) {
        throw new ExtractError('TOO_MANY_IMAGES')
      }
      images.set(hash, { sha256: hash, contentType: type, data: encoded.data })
    }
  }
  onProgress?.({ phase: 'images', done: imageParts.length, total: imageParts.length })

  const blocks: ManuscriptBlock[] = []
  let carryBreak = false
  for (const part of parts) {
    let block: Omit<ManuscriptBlock, 'seq'>
    if ('lines' in part) {
      block = toBlock(part, layout)
      if (block.runs.length === 0) {
        carryBreak ||= block.pageBreakBefore
        continue
      }
    } else {
      const hash = hashes.get(part)
      if (!hash) continue
      block = {
        type: 'IMAGE',
        runs: [],
        styleId: null,
        styleName: null,
        outlineLevel: null,
        align: null,
        relativeSize: null,
        pageBreakBefore: false,
        quote: false,
        list: null,
        imageSha256: hash,
        imageAlt: null,
        page: null,
        anchor: null,
        warnings: [],
      }
    }
    if (carryBreak) {
      block.pageBreakBefore = true
      carryBreak = false
    }
    if (block.runs.length > limits.maxRunsPerBlock) throw new ExtractError('BLOCK_TOO_COMPLEX', String(blocks.length))
    const length = block.runs.reduce((n, r) => n + r.text.length, 0)
    if (length > limits.maxBlockText) throw new ExtractError('BLOCK_TOO_LONG', String(blocks.length))
    blocks.push({ seq: blocks.length, ...block })
    if (blocks.length > limits.maxBlocks) throw new ExtractError('TOO_MANY_BLOCKS')
  }
  if (blocks.length === 0) throw new ExtractError('EMPTY_DOCUMENT')
  return { blocks, images: [...images.values()], warnings, textLength }
}
