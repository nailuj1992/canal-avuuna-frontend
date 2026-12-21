/**
 * Comparacion estructural de dos documentos Tiptap (mismo idioma), para pintarla al estilo de GitHub.
 *
 * No se compara el JSON serializado: cada documento se aplana en BLOQUES (parrafo, encabezado, imagen, separador) que
 * conservan su contenedor (cita, lista), sus atributos relevantes y su texto con marcas. Los bloques se alinean con LCS;
 * los pares borrado/añadido parecidos se muestran como un bloque MODIFICADO con diff por palabras (incluidas las marcas:
 * una palabra que solo cambia de formato se marca como tal). El resultado es solo informativo: no decide nada.
 */

/** Marcas de formato que admite el esquema de los capitulos (components/stories/extensions.ts, TiptapDocument). */
export const DIFF_MARKS = ['bold', 'italic', 'underline', 'strike'] as const
export type DiffMark = (typeof DIFF_MARKS)[number]

export type BlockKind = 'paragraph' | 'heading' | 'image' | 'rule'

/** Un trozo de texto con sus marcas. Un salto de linea forzado (hardBreak) es un run con text '\n'. */
export interface Run {
  text: string
  marks: DiffMark[]
}

export interface DiffBlock {
  kind: BlockKind
  /** Contenedores desde la raiz: 'blockquote', 'bulletList', 'orderedList' (los listItem no cuentan). */
  container: string[]
  /** Nivel de encabezado (2, 3) o null. */
  level: number | null
  /** Alineacion del texto (null = por defecto). */
  align: string | null
  /** Solo imagenes. */
  image: { src: string; alt: string | null; align: string | null; width: number | null } | null
  runs: Run[]
  /** Texto plano (para la similitud). */
  text: string
}

export type SegmentOp = 'equal' | 'insert' | 'delete' | 'format'

export interface Segment extends Run {
  op: SegmentOp
}

/** Que cambio en un bloque modificado, aparte del texto. */
export type BlockChange = 'text' | 'format' | 'level' | 'kind' | 'align' | 'container' | 'image'

export type DiffLineType = 'context' | 'added' | 'removed' | 'modified'

export interface DiffLine {
  type: DiffLineType
  /** Numero de bloque (desde 1) en cada documento; null si no existe en ese lado. */
  oldNo: number | null
  newNo: number | null
  old: DiffBlock | null
  new: DiffBlock | null
  /** Solo 'modified': segmentos del lado viejo (equal/delete/format) y del nuevo (equal/insert/format). */
  oldSegments?: Segment[]
  newSegments?: Segment[]
  changes?: BlockChange[]
}

export interface DiffStats {
  added: number
  removed: number
  modified: number
  unchanged: number
  wordsAdded: number
  wordsRemoved: number
  formatChanges: number
  imageChanges: number
  headingChanges: number
}

export interface DocumentDiff {
  lines: DiffLine[]
  stats: DiffStats
  /** Titulo viejo y nuevo, si se pasaron y son distintos. */
  title: { old: string; new: string } | null
  /** true si la alineacion se hizo por aproximacion (documentos enormes). */
  approximate: boolean
}

interface JsonNode {
  type?: string
  text?: string
  attrs?: Record<string, unknown>
  marks?: { type?: string }[]
  content?: JsonNode[]
}

const MARK_SET = new Set<string>(DIFF_MARKS)
/** Celdas maximas de la tabla LCS (bloques y palabras): por encima se alinea por aproximacion. */
const MAX_LCS_CELLS = 4_000_000
/** Similitud minima (0..1) para tratar un borrado + un añadido como una modificacion. */
export const MODIFIED_THRESHOLD = 0.4

// ---------------------------------------------------------------------------------------------------------------
// Aplanado
// ---------------------------------------------------------------------------------------------------------------

/** Aplana un documento Tiptap en bloques comparables. Tolera documentos vacios o mal formados (no lanza). */
export function flattenDocument(doc: unknown): DiffBlock[] {
  const blocks: DiffBlock[] = []
  const walk = (node: JsonNode, container: string[]) => {
    if (!node || typeof node !== 'object') return
    switch (node.type) {
      case 'paragraph':
      case 'heading': {
        const runs = inlineRuns(node.content ?? [])
        blocks.push({
          kind: node.type,
          container,
          level: node.type === 'heading' ? Number(node.attrs?.level ?? 2) : null,
          align: stringOrNull(node.attrs?.textAlign),
          image: null,
          runs,
          text: runs.map((r) => r.text).join(''),
        })
        return
      }
      case 'image': {
        const attrs = node.attrs ?? {}
        const image = {
          src: typeof attrs.src === 'string' ? attrs.src : '',
          alt: stringOrNull(attrs.alt),
          align: stringOrNull(attrs.align),
          width: typeof attrs.width === 'number' ? attrs.width : null,
        }
        blocks.push({ kind: 'image', container, level: null, align: null, image, runs: [], text: image.alt ?? '' })
        return
      }
      case 'horizontalRule':
        blocks.push({ kind: 'rule', container, level: null, align: null, image: null, runs: [], text: '' })
        return
      case 'blockquote':
      case 'bulletList':
      case 'orderedList':
        for (const child of node.content ?? []) walk(child, [...container, node.type])
        return
      default:
        // doc, listItem y cualquier nodo contenedor: se recorre su contenido.
        for (const child of node.content ?? []) walk(child, container)
    }
  }
  walk(doc as JsonNode, [])
  return blocks
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

function inlineRuns(content: JsonNode[]): Run[] {
  const runs: Run[] = []
  for (const node of content) {
    if (node.type === 'hardBreak') runs.push({ text: '\n', marks: [] })
    else if (node.type === 'text' && typeof node.text === 'string') {
      const marks = (node.marks ?? [])
        .map((m) => m.type)
        .filter((m): m is DiffMark => typeof m === 'string' && MARK_SET.has(m))
        .sort((x, y) => x.localeCompare(y))
      runs.push({ text: node.text, marks })
    }
  }
  return mergeRuns(runs)
}

/** Une runs contiguos con las mismas marcas (Tiptap puede partirlos sin motivo visible). */
function mergeRuns<T extends Run>(runs: T[], same: (a: T, b: T) => boolean = () => true): T[] {
  const out: T[] = []
  for (const run of runs) {
    if (run.text === '') continue
    const last = out[out.length - 1]
    if (last && sameMarks(last.marks, run.marks) && same(last, run)) last.text += run.text
    else out.push({ ...run, marks: [...run.marks] })
  }
  return out
}

function sameMarks(a: DiffMark[], b: DiffMark[]): boolean {
  return a.length === b.length && a.every((m, i) => m === b[i])
}

/** Firma exacta de un bloque: dos bloques con la misma firma se pintan igual. */
export function blockSignature(b: DiffBlock): string {
  return JSON.stringify([
    b.kind,
    b.container,
    b.level,
    b.align,
    b.image,
    b.runs.map((r) => [r.text, r.marks]),
  ])
}

// ---------------------------------------------------------------------------------------------------------------
// LCS generico
// ---------------------------------------------------------------------------------------------------------------

type Op = { op: 'equal'; a: number; b: number } | { op: 'delete'; a: number } | { op: 'insert'; b: number }

/**
 * Secuencia de operaciones que convierte {@code a} en {@code b}. Recorta prefijo y sufijo comunes y aplica LCS al
 * centro; si el centro es demasiado grande, lo marca entero como borrado + añadido (aproximado).
 */
function diffSequences(a: string[], b: string[]): { ops: Op[]; approximate: boolean } {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const ops: Op[] = []
  for (let i = 0; i < start; i++) ops.push({ op: 'equal', a: i, b: i })
  const n = endA - start
  const m = endB - start
  const exact = n > 0 && m > 0 && (n + 1) * (m + 1) <= MAX_LCS_CELLS
  if (exact) {
    lcsOps(a, b, start, n, m, ops)
  } else {
    for (let i = 0; i < n; i++) ops.push({ op: 'delete', a: start + i })
    for (let j = 0; j < m; j++) ops.push({ op: 'insert', b: start + j })
  }
  for (let k = 0; k < a.length - endA; k++) ops.push({ op: 'equal', a: endA + k, b: endB + k })
  return { ops, approximate: !exact && n > 0 && m > 0 }
}

/** LCS exacta del tramo central ({@code n} x {@code m} elementos desde {@code start}). */
function lcsOps(a: string[], b: string[], start: number, n: number, m: number, ops: Op[]) {
  // Tabla de longitudes desde el final, para reconstruir el camino hacia delante.
  const width = m + 1
  const table = new Uint32Array((n + 1) * width)
  const at = (i: number, j: number) => table[i * width + j] as number
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * width + j] = a[start + i] === b[start + j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1))
    }
  }
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[start + i] === b[start + j]) {
      ops.push({ op: 'equal', a: start + i, b: start + j })
      i++
      j++
    } else if (at(i + 1, j) >= at(i, j + 1)) {
      ops.push({ op: 'delete', a: start + i })
      i++
    } else {
      ops.push({ op: 'insert', b: start + j })
      j++
    }
  }
  for (; i < n; i++) ops.push({ op: 'delete', a: start + i })
  for (; j < m; j++) ops.push({ op: 'insert', b: start + j })
}

// ---------------------------------------------------------------------------------------------------------------
// Diff por palabras dentro de un bloque
// ---------------------------------------------------------------------------------------------------------------

interface Token {
  text: string
  marks: DiffMark[]
}

const TOKEN = /\n|\s+|[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu

function tokenize(runs: Run[]): Token[] {
  const tokens: Token[] = []
  for (const run of runs) {
    for (const match of run.text.matchAll(TOKEN)) tokens.push({ text: match[0], marks: run.marks })
  }
  return tokens
}

const isWord = (text: string) => /[\p{L}\p{N}]/u.test(text)

/** Segmentos viejo/nuevo de un bloque modificado, y si alguna palabra cambio solo de formato. */
export function diffInline(oldRuns: Run[], newRuns: Run[]) {
  const a = tokenize(oldRuns)
  const b = tokenize(newRuns)
  const { ops } = diffSequences(
    a.map((t) => t.text),
    b.map((t) => t.text),
  )
  const acc: InlineAccumulator = {
    oldSegments: [],
    newSegments: [],
    wordsAdded: 0,
    wordsRemoved: 0,
    formatChanged: false,
  }
  for (const op of ops) applyInlineOp(op, a, b, acc)
  const sameOp = (x: Segment, y: Segment) => x.op === y.op
  return {
    oldSegments: mergeRuns(acc.oldSegments, sameOp),
    newSegments: mergeRuns(acc.newSegments, sameOp),
    wordsAdded: acc.wordsAdded,
    wordsRemoved: acc.wordsRemoved,
    formatChanged: acc.formatChanged,
  }
}

interface InlineAccumulator {
  oldSegments: Segment[]
  newSegments: Segment[]
  wordsAdded: number
  wordsRemoved: number
  formatChanged: boolean
}

function applyInlineOp(op: Op, a: Token[], b: Token[], acc: InlineAccumulator) {
  if (op.op === 'delete') {
    const ta = a[op.a] as Token
    if (isWord(ta.text)) acc.wordsRemoved++
    acc.oldSegments.push({ ...ta, op: 'delete' })
    return
  }
  if (op.op === 'insert') {
    const tb = b[op.b] as Token
    if (isWord(tb.text)) acc.wordsAdded++
    acc.newSegments.push({ ...tb, op: 'insert' })
    return
  }
  const ta = a[op.a] as Token
  const tb = b[op.b] as Token
  const format = !sameMarks(ta.marks, tb.marks)
  if (format && ta.text.trim() !== '') acc.formatChanged = true
  const segmentOp = format ? 'format' : 'equal'
  acc.oldSegments.push({ ...ta, op: segmentOp })
  acc.newSegments.push({ ...tb, op: segmentOp })
}

// ---------------------------------------------------------------------------------------------------------------
// Similitud y emparejado de bloques
// ---------------------------------------------------------------------------------------------------------------

/** Similitud 0..1 de dos bloques (Dice sobre palabras; las imagenes por su fuente). */
export function blockSimilarity(a: DiffBlock, b: DiffBlock): number {
  if (a.kind === 'image' || b.kind === 'image') {
    if (a.kind !== b.kind) return 0
    return a.image?.src === b.image?.src ? 1 : 0.5
  }
  if (a.kind === 'rule' || b.kind === 'rule') return a.kind === b.kind ? 1 : 0
  const wa = words(a.text)
  const wb = words(b.text)
  if (wa.length === 0 && wb.length === 0) return 1
  if (wa.length === 0 || wb.length === 0) return 0
  const counts = new Map<string, number>()
  for (const w of wa) counts.set(w, (counts.get(w) ?? 0) + 1)
  let common = 0
  for (const w of wb) {
    const c = counts.get(w) ?? 0
    if (c > 0) {
      common++
      counts.set(w, c - 1)
    }
  }
  return (2 * common) / (wa.length + wb.length)
}

function words(text: string): string[] {
  return (text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) as string[]
}

function blockChanges(a: DiffBlock, b: DiffBlock, formatChanged: boolean, textChanged: boolean): BlockChange[] {
  const changes: BlockChange[] = []
  if (textChanged) changes.push('text')
  if (formatChanged) changes.push('format')
  if (a.kind !== b.kind) changes.push('kind')
  else if (a.level !== b.level) changes.push('level')
  if (a.align !== b.align) changes.push('align')
  if (a.container.join('>') !== b.container.join('>')) changes.push('container')
  if (a.kind === 'image' && b.kind === 'image' && JSON.stringify(a.image) !== JSON.stringify(b.image)) {
    changes.push('image')
  }
  return changes
}

// ---------------------------------------------------------------------------------------------------------------
// Diff de documentos
// ---------------------------------------------------------------------------------------------------------------

export interface DiffInput {
  doc: unknown
  title?: string | null
}

/** Compara dos versiones del MISMO idioma. {@code before} puede ser null (no existia: todo es añadido). */
export function diffDocuments(before: DiffInput | null, after: DiffInput): DocumentDiff {
  const oldBlocks = before ? flattenDocument(before.doc) : []
  const newBlocks = flattenDocument(after.doc)
  const { ops, approximate } = diffSequences(oldBlocks.map(blockSignature), newBlocks.map(blockSignature))

  const lines: DiffLine[] = []
  const stats: DiffStats = {
    added: 0,
    removed: 0,
    modified: 0,
    unchanged: 0,
    wordsAdded: 0,
    wordsRemoved: 0,
    formatChanges: 0,
    imageChanges: 0,
    headingChanges: 0,
  }
  let k = 0
  while (k < ops.length) {
    const op = ops[k] as Op
    if (op.op === 'equal') {
      lines.push({
        type: 'context',
        oldNo: op.a + 1,
        newNo: op.b + 1,
        old: oldBlocks[op.a] as DiffBlock,
        new: newBlocks[op.b] as DiffBlock,
      })
      stats.unchanged++
      k++
      continue
    }
    // Un tramo de cambios: borrados e insertados hasta el siguiente bloque igual.
    const deleted: number[] = []
    const inserted: number[] = []
    while (k < ops.length && (ops[k] as Op).op !== 'equal') {
      const change = ops[k] as Op
      if (change.op === 'delete') deleted.push(change.a)
      else if (change.op === 'insert') inserted.push(change.b)
      k++
    }
    lines.push(...pairHunk(deleted, inserted, oldBlocks, newBlocks, stats))
  }
  const oldTitle = before?.title ?? null
  const newTitle = after.title ?? null
  const title = oldTitle !== null && newTitle !== null && oldTitle !== newTitle ? { old: oldTitle, new: newTitle } : null
  return { lines, stats, title, approximate }
}

/**
 * Empareja los borrados y añadidos de un tramo, en orden: cada borrado se une al primer añadido pendiente
 * suficientemente parecido (sin cruzar emparejados anteriores), lo que no se empareja queda como borrado/añadido.
 */
function pairHunk(
  deleted: number[],
  inserted: number[],
  oldBlocks: DiffBlock[],
  newBlocks: DiffBlock[],
  stats: DiffStats,
): DiffLine[] {
  const lines: DiffLine[] = []
  let next = 0
  const pushInserted = (until: number) => {
    for (; next < until; next++) {
      const b = inserted[next] as number
      lines.push(addedLine(b, newBlocks[b] as DiffBlock, stats))
    }
  }
  for (const a of deleted) {
    const oldBlock = oldBlocks[a] as DiffBlock
    const match = findMatch(oldBlock, inserted, next, newBlocks)
    if (match < 0) {
      lines.push(removedLine(a, oldBlock, stats))
      continue
    }
    pushInserted(match)
    const b = inserted[match] as number
    lines.push(modifiedLine(a, oldBlock, b, newBlocks[b] as DiffBlock, stats))
    next = match + 1
  }
  pushInserted(inserted.length)
  return lines
}

/** Primer añadido pendiente suficientemente parecido, en una ventana corta (un parrafo movido lejos se ve como
 * borrado + añadido, que es mas honesto). -1 si no hay. */
function findMatch(oldBlock: DiffBlock, inserted: number[], from: number, newBlocks: DiffBlock[]): number {
  for (let j = from; j < Math.min(inserted.length, from + 8); j++) {
    if (blockSimilarity(oldBlock, newBlocks[inserted[j] as number] as DiffBlock) >= MODIFIED_THRESHOLD) return j
  }
  return -1
}

function countKind(block: DiffBlock, stats: DiffStats) {
  if (block.kind === 'image') stats.imageChanges++
  if (block.kind === 'heading') stats.headingChanges++
}

function addedLine(b: number, block: DiffBlock, stats: DiffStats): DiffLine {
  stats.added++
  stats.wordsAdded += words(block.text).length
  countKind(block, stats)
  return { type: 'added', oldNo: null, newNo: b + 1, old: null, new: block }
}

function removedLine(a: number, block: DiffBlock, stats: DiffStats): DiffLine {
  stats.removed++
  stats.wordsRemoved += words(block.text).length
  countKind(block, stats)
  return { type: 'removed', oldNo: a + 1, newNo: null, old: block, new: null }
}

function modifiedLine(a: number, oldBlock: DiffBlock, b: number, newBlock: DiffBlock, stats: DiffStats): DiffLine {
  const inline = diffInline(oldBlock.runs, newBlock.runs)
  const changes = blockChanges(oldBlock, newBlock, inline.formatChanged, oldBlock.text !== newBlock.text)
  stats.modified++
  stats.wordsAdded += inline.wordsAdded
  stats.wordsRemoved += inline.wordsRemoved
  if (changes.includes('format')) stats.formatChanges++
  if (changes.includes('image')) stats.imageChanges++
  if (oldBlock.kind === 'heading' || newBlock.kind === 'heading') stats.headingChanges++
  return {
    type: 'modified',
    oldNo: a + 1,
    newNo: b + 1,
    old: oldBlock,
    new: newBlock,
    oldSegments: inline.oldSegments,
    newSegments: inline.newSegments,
    changes,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Plegado de contexto
// ---------------------------------------------------------------------------------------------------------------

export type DiffRow = { kind: 'line'; line: DiffLine } | { kind: 'fold'; id: number; lines: DiffLine[] }

/**
 * Pliega los tramos largos sin cambios dejando {@code context} bloques visibles a cada lado de un cambio (como los
 * "hunks" de GitHub). Los plegados se pueden desplegar en la vista.
 */
export function foldContext(lines: DiffLine[], context = 2): DiffRow[] {
  const rows: DiffRow[] = []
  let fold: DiffLine[] = []
  let foldId = 0
  const changedAt = lines.map((l) => l.type !== 'context')
  const nearChange = (i: number) => {
    for (let d = -context; d <= context; d++) if (changedAt[i + d]) return true
    return false
  }
  const flush = () => {
    if (fold.length === 0) return
    if (fold.length <= 1) rows.push(...fold.map((line) => ({ kind: 'line' as const, line })))
    else rows.push({ kind: 'fold', id: foldId++, lines: fold })
    fold = []
  }
  lines.forEach((line, i) => {
    if (line.type === 'context' && !nearChange(i)) fold.push(line)
    else {
      flush()
      rows.push({ kind: 'line', line })
    }
  })
  flush()
  return rows
}

/** Hay alguna diferencia. */
export const hasChanges = (diff: DocumentDiff) =>
  diff.title !== null || diff.lines.some((l) => l.type !== 'context')
