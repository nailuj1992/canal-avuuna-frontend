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

const TAG = /<(\/?)([A-Za-z_][\w.:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g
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

/**
 * Recorre las etiquetas del XML (el de Word no tiene "<" sueltos: van escapados) y numera los parrafos igual que el
 * extractor: los que estan dentro de cuadros de texto, alternativas, borrados o ecuaciones no cuentan.
 */
export function scanParagraphs(xml: string): { paragraphs: Paragraph[]; maxBookmarkId: number; anchors: Set<string> } {
  const paragraphs: Paragraph[] = []
  const anchors = new Set<string>()
  let maxBookmarkId = -1
  let skipDepth = 0
  let current: Paragraph | null = null
  let awaitingFirstChild = false
  let inPPr = false
  TAG.lastIndex = 0
  for (let m = TAG.exec(xml); m; m = TAG.exec(xml)) {
    const closing = m[1] === '/'
    const name = m[2] as string
    const attrs = m[3] ?? ''
    const selfClosing = m[4] === '/'
    const end = m.index + m[0].length
    if (name === 'w:bookmarkStart') {
      const id = ID_ATTR.exec(attrs)
      if (id) maxBookmarkId = Math.max(maxBookmarkId, Number(id[1]))
      const anchor = anchorOf(NAME_ATTR.exec(attrs)?.[1] ?? '')
      if (anchor) {
        anchors.add(anchor)
        if (current && skipDepth === 0) current.anchors.push(anchor)
      }
    } else if (name === 'w:bookmarkEnd') {
      const id = ID_ATTR.exec(attrs)
      if (id) maxBookmarkId = Math.max(maxBookmarkId, Number(id[1]))
    }
    if (skipDepth > 0) {
      if (closing) skipDepth--
      else if (!selfClosing) skipDepth++
      continue
    }
    if (!closing && (SKIPPED_CONTAINERS.has(name) || SKIPPED_ELEMENTS.has(name))) {
      if (!selfClosing) skipDepth++
      awaitingFirstChild = false
      continue
    }
    if (name === 'w:p' && !closing) {
      if (selfClosing) {
        // Parrafo vacio: cuenta, pero nunca es un titulo.
        paragraphs.push({ insertAt: -1, start: m.index, end, anchors: [] })
        continue
      }
      current = { insertAt: end, start: m.index, end, anchors: [] }
      paragraphs.push(current)
      awaitingFirstChild = true
      continue
    }
    if (!current) continue
    if (name === 'w:p' && closing) {
      current.end = end
      current = null
      awaitingFirstChild = false
      continue
    }
    if (awaitingFirstChild && !closing) {
      awaitingFirstChild = false
      if (name === 'w:pPr') {
        if (selfClosing) current.insertAt = end
        else inPPr = true
      }
      continue
    }
    if (inPPr && closing && name === 'w:pPr') {
      inPPr = false
      current.insertAt = end
    }
  }
  return { paragraphs, maxBookmarkId, anchors }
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
