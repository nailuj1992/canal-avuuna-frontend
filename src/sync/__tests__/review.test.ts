import { describe, expect, it } from 'vitest'
import {
  applyCounts,
  blockers,
  canApply,
  EXCLUDED_BY_ADMIN,
  groupByBook,
  reorderCounts,
  sameReorder,
  withLocalImages,
} from '../review'
import type { OrderChange, SyncAnalysis, SyncItem } from 'src/types/sync'

const item = (key: string, over: Partial<SyncItem> = {}): SyncItem => ({
  key,
  kind: 'CHAPTER',
  status: 'NEW',
  parentKey: 's1',
  title: key,
  ordinal: 1,
  targetId: null,
  targetTitle: null,
  targetBookId: null,
  targetVersion: null,
  targetUpdatedAt: null,
  publication: null,
  candidates: [],
  included: true,
  updateSlug: false,
  changes: null,
  notices: [],
  ...over,
})

const analysis = (items: SyncItem[]): SyncAnalysis => ({
  storyId: null,
  baseRevision: 1,
  outline: { sections: [], doubtful: [], notices: [] },
  items,
  summary: {
    books: 1,
    chapters: items.length,
    created: 0,
    modified: 0,
    unchanged: 0,
    absent: 0,
    conflicts: 0,
    withErrors: 0,
    included: items.filter((i) => i.included).length,
  },
  orderDiffers: false,
  notices: [],
  analyzedAt: '2026-01-01T00:00:00Z',
})

describe('review helpers', () => {
  it('groups chapters under their book and keeps orphans apart', () => {
    const groups = groupByBook([
      item('s1', { kind: 'BOOK', parentKey: null }),
      item('c1'),
      item('w1', { status: 'ABSENT', parentKey: 'b-web' }),
      item('c2'),
    ])
    expect(groups.map((g) => [g.book?.key ?? null, g.chapters.map((c) => c.key)])).toEqual([
      ['s1', ['c1', 'c2']],
      [null, ['w1']],
    ])
  })

  it('blocks applying until conflicts are resolved or explicitly excluded', () => {
    const conflict = item('c1', { status: 'CONFLICT', included: false })
    expect(canApply(analysis([conflict, item('c2')]))).toBe(false)
    expect(blockers(analysis([conflict])).conflicts).toBe(1)

    const excluded = { ...conflict, notices: [{ code: EXCLUDED_BY_ADMIN, level: 'INFO' as const, detail: null, seq: null }] }
    expect(canApply(analysis([excluded, item('c2')]))).toBe(true)
    // Excluido no basta si no queda nada que aplicar.
    expect(canApply(analysis([excluded]))).toBe(false)
  })

  it('blocks included items with errors', () => {
    const broken = item('c1', { notices: [{ code: 'EMPTY_PUBLISHED', level: 'ERROR', detail: null, seq: null }] })
    expect(canApply(analysis([broken]))).toBe(false)
    expect(canApply(analysis([{ ...broken, included: false }, item('c2')]))).toBe(true)
  })

  it('counts what will be created and updated', () => {
    expect(
      applyCounts(analysis([item('c1'), item('c2', { status: 'MODIFIED' }), item('c3', { included: false })])),
    ).toEqual({ created: 1, updated: 1 })
  })

  it('swaps not yet uploaded images for local copies', () => {
    const sha = 'a'.repeat(64)
    const doc = {
      type: 'doc',
      content: [
        { type: 'image', attrs: { src: `https://cdn.test/x/chapters/sync/${sha}.png`, alt: 'mapa' } },
        { type: 'image', attrs: { src: 'https://cdn.test/x/chapters/otra.png' } },
        { type: 'paragraph', content: [{ type: 'text', text: 'hola' }] },
      ],
    }
    const result = withLocalImages(doc, new Map([[sha, 'blob:local']])) as typeof doc
    expect(result.content[0]?.attrs).toEqual({ src: 'blob:local', alt: 'mapa' })
    expect(result.content[1]?.attrs?.src).toBe('https://cdn.test/x/chapters/otra.png')
    expect(doc.content[0]?.attrs?.src).toContain('chapters/sync/') // el original no cambia
  })

  it('allows applying only a reorder once it is accepted', () => {
    const change: OrderChange = {
      kind: 'CHAPTER',
      parentKey: 's1',
      parentId: 'b1',
      parentTitle: 'Libro',
      current: [
        { id: 'a', itemKey: 'c1', title: 'A' },
        { id: 'b', itemKey: 'c2', title: 'B' },
        { id: 'x', itemKey: null, title: 'X' },
      ],
      proposed: [
        { id: 'b', itemKey: 'c2', title: 'B' },
        { id: null, itemKey: 'c3', title: 'Nuevo' },
        { id: 'a', itemKey: 'c1', title: 'A' },
        { id: 'x', itemKey: null, title: 'X' },
      ],
    }
    const onlyOrder = { ...analysis([item('c1', { status: 'UNCHANGED', included: false })]), reorder: [change] }
    expect(canApply(onlyOrder)).toBe(false)
    expect(canApply(onlyOrder, true)).toBe(true)
    expect(canApply({ ...onlyOrder, reorder: [] }, true)).toBe(false)
    expect(reorderCounts([change])).toEqual({ books: 0, chapters: 2 })
    expect(sameReorder([change], [structuredClone(change)])).toBe(true)
    expect(sameReorder([change], [])).toBe(false)
  })
})
