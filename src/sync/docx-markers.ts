import { strToU8, unzipSync, zipSync, type Unzipped } from 'fflate'
import { ANCHOR, SKIPPED_CONTAINERS, SKIPPED_ELEMENTS } from './docx-extract'
import { ARCHIVE_LIMITS, type ArchiveLimits, ExtractError, type ManuscriptBlock } from './manuscript'

/**
 * Pone en el .docx del administrador un marcador de Word invisible en el titulo de cada capitulo sincronizado
 * ("ca_" + id del capitulo, sin guiones: Word no admite guiones en los nombres de marcadores). Con esa copia, las
 * proximas sincronizaciones reconocen cada capitulo por su marcador aunque cambien su titulo o su texto.
 *
 * Ocurre solo en el navegador: el archivo nunca se envia. Solo se toca word/document.xml, insertando
 * <w:bookmarkStart/><w:bookmarkEnd/> al principio de cada parrafo de titulo; el resto del archivo se copia igual.
 */

/** Un capitulo del informe: el bloque de su titulo y su id en el sitio. */
export interface MarkerTarget {
  seq: number
  chapterId: string
  title: string
}

export type MarkerSkip = 'TEXT_MISMATCH' | 'OTHER_MARKER' | 'MARKER_ELSEWHERE' | 'NOT_FOUND'

export interface MarkerResult {
  data: Uint8Array
  /** Marcadores nuevos. */
  added: number
  /** Capitulos que ya tenian su marcador. */
  kept: number
  skipped: { title: string; reason: MarkerSkip }[]
}

/** Nombre del marcador de un capitulo (el extractor lo lee como "ca-<uuid>"). */
export function markerName(chapterId: string): string {
  return `ca_${chapterId.replace(/-/g, '').toLowerCase()}`
}

/** "ca-<uuid>" de un nombre de marcador, o null si no es de capitulo. */
function anchorOf(name: string): string | null {
  const m = ANCHOR.exec(name)
  return m ? `ca-${m[1]}-${m[2]}-${m[3]}-${m[4]}-${m[5]}`.toLowerCase() : null
}

const TAG_NAME = /^[A-Za-z_][\w.:-]*$/
const NAME_ATTR = /\bw:name\s*=\s*"([^"]*)"/
const ID_ATTR = /\bw:id\s*=\s*"(\d+)"/

/** Un parrafo de word/document.xml que el extractor lee, con donde se puede insertar un marcador. */
interface Paragraph {
  /** Despues de <w:pPr>...</w:pPr> (que debe ir primero) o de la etiqueta de apertura. */
  insertAt: number
  start: number
  end: number
  anchors: string[]
}

/** Una etiqueta del XML. */
interface Tag {
  name: string
  attrs: string
  closing: boolean
  selfClosing: boolean
  start: number
  end: number
}

/**
 * Las etiquetas del XML, en orden. El de Word no tiene "<" ni ">" sueltos (van escapados, tambien en los atributos), asi
 * que basta buscar "<" y el siguiente ">".
 */
function* tags(xml: string): Generator<Tag> {
  let from = xml.indexOf('<')
  while (from >= 0) {
    const close = xml.indexOf('>', from)
    if (close < 0) return
    let body = xml.slice(from + 1, close)
    const closing = body.startsWith('/')
    const selfClosing = body.endsWith('/')
    if (closing) body = body.slice(1)
    if (selfClosing) body = body.slice(0, -1)
    const space = body.search(/\s/)
    const name = space < 0 ? body : body.slice(0, space)
    if (TAG_NAME.test(name)) {
      yield { name, attrs: space < 0 ? '' : body.slice(space), closing, selfClosing, start: from, end: close + 1 }
    }
    from = xml.indexOf('<', close + 1)
  }
}

export interface ParagraphScan {
  paragraphs: Paragraph[]
  maxBookmarkId: number
  anchors: Set<string>
}

/**
 * Numera los parrafos igual que el extractor: los que estan dentro de cuadros de texto, alternativas, borrados o
 * ecuaciones no cuentan.
 */
class ParagraphScanner {
  readonly result: ParagraphScan = { paragraphs: [], maxBookmarkId: -1, anchors: new Set() }
  private skipDepth = 0
  private current: Paragraph | null = null
  private awaitingFirstChild = false
  private inPPr = false

  visit(tag: Tag) {
    this.bookmark(tag)
    if (this.skipDepth > 0) {
      if (tag.closing) this.skipDepth--
      else if (!tag.selfClosing) this.skipDepth++
      return
    }
    if (!tag.closing && (SKIPPED_CONTAINERS.has(tag.name) || SKIPPED_ELEMENTS.has(tag.name))) {
      if (!tag.selfClosing) this.skipDepth++
      this.awaitingFirstChild = false
      return
    }
    if (tag.name === 'w:p') this.paragraph(tag)
    else if (this.current) this.inside(this.current, tag)
  }

  private bookmark(tag: Tag) {
    if (tag.name !== 'w:bookmarkStart' && tag.name !== 'w:bookmarkEnd') return
    const id = ID_ATTR.exec(tag.attrs)
    if (id) this.result.maxBookmarkId = Math.max(this.result.maxBookmarkId, Number(id[1]))
    if (tag.name !== 'w:bookmarkStart') return
    const anchor = anchorOf(NAME_ATTR.exec(tag.attrs)?.[1] ?? '')
    if (!anchor) return
    this.result.anchors.add(anchor)
    if (this.current && this.skipDepth === 0) this.current.anchors.push(anchor)
  }

  private paragraph(tag: Tag) {
    if (tag.closing) {
      if (this.current) this.current.end = tag.end
      this.current = null
      this.awaitingFirstChild = false
    } else if (tag.selfClosing) {
      // Parrafo vacio: cuenta, pero nunca es un titulo.
      this.result.paragraphs.push({ insertAt: -1, start: tag.start, end: tag.end, anchors: [] })
    } else {
      this.current = { insertAt: tag.end, start: tag.start, end: tag.end, anchors: [] }
      this.result.paragraphs.push(this.current)
      this.awaitingFirstChild = true
    }
  }

  /** El marcador va despues de las propiedades del parrafo (w:pPr, que debe ir primero). */
  private inside(current: Paragraph, tag: Tag) {
    if (this.awaitingFirstChild && !tag.closing) {
      this.awaitingFirstChild = false
      if (tag.name === 'w:pPr' && tag.selfClosing) current.insertAt = tag.end
      else if (tag.name === 'w:pPr') this.inPPr = true
    } else if (this.inPPr && tag.closing && tag.name === 'w:pPr') {
      this.inPPr = false
      current.insertAt = tag.end
    }
  }
}

export function scanParagraphs(xml: string): ParagraphScan {
  const scanner = new ParagraphScanner()
  for (const tag of tags(xml)) scanner.visit(tag)
  return scanner.result
}

const normalize = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

function blockText(block: ManuscriptBlock | undefined): string {
  return block ? block.runs.map((r) => r.text).join('') : ''
}

/** Descomprime el archivo entero, sin pasar de los limites (un .docx que miente sobre su tamaño se rechaza). */
function unzipAll(data: Uint8Array, limits: ArchiveLimits): Unzipped {
  let total = 0
  let entries = 0
  let tooLarge = false
  let files: Unzipped
  try {
    files = unzipSync(data, {
      filter: (file) => {
        entries++
        total += file.originalSize
        if (entries > limits.maxEntries || file.originalSize > limits.maxEntryBytes) tooLarge = true
        if (total > limits.maxUncompressedBytes) tooLarge = true
        return !tooLarge
      },
    })
  } catch (e) {
    throw new ExtractError('NOT_DOCX', (e as Error).message)
  }
  if (tooLarge) throw new ExtractError('ARCHIVE_TOO_LARGE')
  if (!files['word/document.xml']) throw new ExtractError('NOT_DOCX', 'word/document.xml')
  return files
}

/**
 * Inserta los marcadores. {@code blocks} y {@code paragraphs} son los de extraer ESTE archivo con el mismo extractor
 * que se sincronizo: cada titulo se busca por su bloque y se comprueba que el texto del bloque contenga el titulo del
 * capitulo (si no, ese capitulo se salta).
 */
export function addMarkers(
  data: Uint8Array,
  blocks: ManuscriptBlock[],
  paragraphs: number[],
  targets: MarkerTarget[],
  limits: ArchiveLimits = ARCHIVE_LIMITS,
): MarkerResult {
  const files = unzipAll(data, limits)
  const xml = new TextDecoder('utf-8').decode(files['word/document.xml'])
  const scan = scanParagraphs(xml)
  const inserts: { at: number; text: string }[] = []
  const skipped: MarkerResult['skipped'] = []
  let kept = 0
  let nextId = scan.maxBookmarkId + 1
  const seen = new Set<number>()

  for (const target of targets) {
    const anchor = `ca-${target.chapterId.toLowerCase()}`
    const paragraphIndex = paragraphs[target.seq]
    const paragraph = paragraphIndex === undefined ? undefined : scan.paragraphs[paragraphIndex]
    if (!paragraph || paragraph.insertAt < 0 || seen.has(paragraphIndex as number)) {
      skipped.push({ title: target.title, reason: 'NOT_FOUND' })
      continue
    }
    const title = normalize(target.title)
    if (title === '' || !normalize(blockText(blocks[target.seq])).includes(title)) {
      skipped.push({ title: target.title, reason: 'TEXT_MISMATCH' })
      continue
    }
    if (paragraph.anchors.includes(anchor)) {
      kept++
      continue
    }
    if (paragraph.anchors.length > 0) {
      skipped.push({ title: target.title, reason: 'OTHER_MARKER' })
      continue
    }
    if (scan.anchors.has(anchor)) {
      skipped.push({ title: target.title, reason: 'MARKER_ELSEWHERE' })
      continue
    }
    seen.add(paragraphIndex as number)
    const id = nextId++
    inserts.push({
      at: paragraph.insertAt,
      text: `<w:bookmarkStart w:id="${id}" w:name="${markerName(target.chapterId)}"/><w:bookmarkEnd w:id="${id}"/>`,
    })
  }

  if (inserts.length === 0) return { data, added: 0, kept, skipped }
  inserts.sort((a, b) => a.at - b.at)
  const parts: string[] = []
  let from = 0
  for (const insert of inserts) {
    parts.push(xml.slice(from, insert.at), insert.text)
    from = insert.at
  }
  parts.push(xml.slice(from))
  files['word/document.xml'] = strToU8(parts.join(''))
  return { data: zipSync(files, { level: 6 }), added: inserts.length, kept, skipped }
}
