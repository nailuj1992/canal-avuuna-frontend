import { describe, expect, it } from 'vitest'
import {
  blockSimilarity,
  diffDocuments,
  diffInline,
  flattenDocument,
  foldContext,
  hasChanges,
  type DiffLine,
} from '../tiptap-diff'

type Mark = 'bold' | 'italic' | 'underline' | 'strike'
const text = (value: string, ...marks: Mark[]) => ({
  type: 'text',
  text: value,
  ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}),
})
const p = (...content: object[]) => ({ type: 'paragraph', content })
const h = (level: number, value: string) => ({ type: 'heading', attrs: { level }, content: [text(value)] })
const img = (src: string, attrs: object = {}) => ({ type: 'image', attrs: { src, alt: null, align: 'center', width: null, ...attrs } })
const doc = (...content: object[]) => ({ type: 'doc', content })

const types = (lines: DiffLine[]) => lines.map((l) => l.type)

describe('flattenDocument', () => {
  it('keeps containers, marks, headings, images and scene breaks', () => {
    const blocks = flattenDocument(
      doc(
        h(2, 'Uno'),
        { type: 'blockquote', content: [p(text('Cita'))] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [p(text('a', 'bold'), text('b', 'bold'))] }] },
        { type: 'horizontalRule' },
        img('https://x/img.webp', { alt: 'Argus' }),
        p(text('línea'), { type: 'hardBreak' }, text('otra')),
      ),
    )
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'paragraph', 'rule', 'image', 'paragraph'])
    expect(blocks[0]?.level).toBe(2)
    expect(blocks[1]?.container).toEqual(['blockquote'])
    expect(blocks[2]?.container).toEqual(['bulletList'])
    // Runs contiguos con las mismas marcas se unen.
    expect(blocks[2]?.runs).toEqual([{ text: 'ab', marks: ['bold'] }])
    expect(blocks[4]?.image?.alt).toBe('Argus')
    expect(blocks[5]?.text).toBe('línea\notra')
  })

  it('tolerates empty or malformed documents', () => {
    expect(flattenDocument(null)).toEqual([])
    expect(flattenDocument({ type: 'doc' })).toEqual([])
    expect(flattenDocument(doc(p()))).toHaveLength(1)
  })
})

describe('diffDocuments', () => {
  it('detects added and removed paragraphs and keeps unchanged context', () => {
    const before = doc(p(text('Uno.')), p(text('Dos.')), p(text('Tres.')))
    const after = doc(p(text('Uno.')), p(text('Tres.')), p(text('Cuatro, nuevo párrafo.')))
    const diff = diffDocuments({ doc: before }, { doc: after })
    expect(types(diff.lines)).toEqual(['context', 'removed', 'context', 'added'])
    expect(diff.stats).toMatchObject({ added: 1, removed: 1, modified: 0, unchanged: 2 })
    expect(diff.lines[1]?.oldNo).toBe(2)
    expect(diff.lines[3]?.newNo).toBe(3)
  })

  it('shows a reworded paragraph as modified with word-level segments', () => {
    const before = doc(p(text('La Legión Ardiente llegó a Argus.')))
    const after = doc(p(text('La Legión Ardiente regresó a Argus.')))
    const diff = diffDocuments({ doc: before }, { doc: after })
    expect(types(diff.lines)).toEqual(['modified'])
    const line = diff.lines[0] as DiffLine
    expect(line.oldSegments?.filter((s) => s.op === 'delete').map((s) => s.text)).toEqual(['llegó'])
    expect(line.newSegments?.filter((s) => s.op === 'insert').map((s) => s.text)).toEqual(['regresó'])
    expect(line.changes).toEqual(['text'])
    expect(diff.stats.wordsAdded).toBe(1)
    expect(diff.stats.wordsRemoved).toBe(1)
  })

  it('flags formatting-only changes', () => {
    const before = doc(p(text('Velen dijo: '), text('basta')))
    const after = doc(p(text('Velen dijo: '), text('basta', 'italic')))
    const diff = diffDocuments({ doc: before }, { doc: after })
    const line = diff.lines[0] as DiffLine
    expect(line.type).toBe('modified')
    expect(line.changes).toEqual(['format'])
    expect(line.newSegments?.find((s) => s.op === 'format')).toMatchObject({ text: 'basta', marks: ['italic'] })
    expect(diff.stats.formatChanges).toBe(1)
    expect(diff.stats.wordsAdded).toBe(0)
  })

  it('detects heading level and alignment changes', () => {
    const before = doc(h(2, 'Capítulo uno'), p(text('Texto')))
    const after = doc(h(3, 'Capítulo uno'), { type: 'paragraph', attrs: { textAlign: 'center' }, content: [text('Texto')] })
    const diff = diffDocuments({ doc: before }, { doc: after })
    expect(diff.lines.map((l) => l.changes)).toEqual([['level'], ['align']])
    expect(diff.stats.headingChanges).toBe(1)
  })

  it('handles images: added, removed and attribute changes', () => {
    const before = doc(p(text('a')), img('https://s/one.webp'), p(text('b')))
    const after = doc(p(text('a')), img('https://s/one.webp', { align: 'left', width: 40 }), p(text('b')), img('https://s/two.webp'))
    const diff = diffDocuments({ doc: before }, { doc: after })
    expect(types(diff.lines)).toEqual(['context', 'modified', 'context', 'added'])
    expect(diff.lines[1]?.changes).toEqual(['image'])
    expect(diff.stats.imageChanges).toBe(2)
  })

  it('treats a missing "before" as everything added, and reports title changes', () => {
    const diff = diffDocuments(null, { doc: doc(p(text('Hola')), p(text('mundo'))), title: 'Uno' })
    expect(types(diff.lines)).toEqual(['added', 'added'])
    expect(diff.title).toBeNull()
    const renamed = diffDocuments({ doc: doc(), title: 'Uno' }, { doc: doc(), title: 'Dos' })
    expect(renamed.title).toEqual({ old: 'Uno', new: 'Dos' })
    expect(hasChanges(renamed)).toBe(true)
  })

  it('does not pair unrelated paragraphs as modifications', () => {
    const before = doc(p(text('El naaru brillaba sobre el bastión.')))
    const after = doc(p(text('Completamente distinto y sin relación alguna.')))
    expect(types(diffDocuments({ doc: before }, { doc: after }).lines)).toEqual(['removed', 'added'])
  })

  it('reports no changes for identical documents', () => {
    const d = doc(h(2, 'T'), p(text('x', 'bold')))
    const diff = diffDocuments({ doc: d }, { doc: structuredClone(d) })
    expect(hasChanges(diff)).toBe(false)
    expect(diff.stats.unchanged).toBe(2)
  })
})

describe('diffInline', () => {
  it('marks inserted and deleted words, keeping punctuation and spaces', () => {
    const r = diffInline([{ text: 'Hola, mundo.', marks: [] }], [{ text: 'Hola, gran mundo.', marks: [] }])
    expect(r.wordsAdded).toBe(1)
    expect(r.wordsRemoved).toBe(0)
    expect(r.newSegments.map((s) => s.text).join('')).toBe('Hola, gran mundo.')
    expect(r.oldSegments.map((s) => s.text).join('')).toBe('Hola, mundo.')
  })
})

describe('blockSimilarity', () => {
  it('scores text overlap and images by source', () => {
    const [a, b, c] = flattenDocument(doc(p(text('uno dos tres')), p(text('uno dos cuatro')), img('s')))
    expect(blockSimilarity(a!, b!)).toBeCloseTo(2 / 3)
    expect(blockSimilarity(a!, c!)).toBe(0)
  })
})

describe('foldContext', () => {
  it('folds long unchanged runs, keeping context around changes', () => {
    const before = doc(...Array.from({ length: 10 }, (_, i) => p(text(`Párrafo ${i}`))))
    const after = doc(...Array.from({ length: 10 }, (_, i) => p(text(i === 5 ? 'Cambiado por completo aquí' : `Párrafo ${i}`))))
    const rows = foldContext(diffDocuments({ doc: before }, { doc: after }).lines, 2)
    // 11 lineas (el cambio es quitar + añadir): 3 plegadas, 2 + 2 cambios + 2 visibles, 2 plegadas.
    expect(rows.map((r) => r.kind)).toEqual(['fold', 'line', 'line', 'line', 'line', 'line', 'line', 'fold'])
    const first = rows[0]
    expect(first?.kind === 'fold' && first.lines.length).toBe(3)
  })
})
