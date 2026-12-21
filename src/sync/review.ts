import type { ItemStatus, OrderChange, SyncAnalysis, SyncItem, SyncNotice } from 'src/types/sync'

/** Codigo del aviso que el back pone a un elemento que el administrador decidio no aplicar. */
export const EXCLUDED_BY_ADMIN = 'EXCLUDED_BY_ADMIN'

export interface BookGroup {
  book: SyncItem | null
  chapters: SyncItem[]
}

/** Los elementos agrupados por libro, en el orden del analisis (documento primero, luego lo ausente). */
export function groupByBook(items: SyncItem[]): BookGroup[] {
  const groups: BookGroup[] = []
  const byKey = new Map<string, BookGroup>()
  for (const item of items) {
    if (item.kind !== 'BOOK') continue
    const group = { book: item, chapters: [] as SyncItem[] }
    byKey.set(item.key, group)
    groups.push(group)
  }
  let orphans: BookGroup | null = null
  for (const item of items) {
    if (item.kind !== 'CHAPTER') continue
    const group = item.parentKey ? byKey.get(item.parentKey) : undefined
    if (group) group.chapters.push(item)
    else {
      if (!orphans) {
        orphans = { book: null, chapters: [] }
        groups.push(orphans)
      }
      orphans.chapters.push(item)
    }
  }
  return groups
}

export const hasErrors = (notices: SyncNotice[]) => notices.some((n) => n.level === 'ERROR')

/** Conflicto que el administrador aun no resolvio (ni eligio a que corresponde ni lo excluyo). */
export const isPendingConflict = (item: SyncItem) =>
  item.status === 'CONFLICT' && !(!item.included && item.notices.some((n) => n.code === EXCLUDED_BY_ADMIN))

/** Lo que impide aplicar (vacio = se puede): mismo criterio que el back, que lo vuelve a comprobar. */
export function blockers(analysis: SyncAnalysis): { conflicts: number; errors: number; structure: boolean } {
  const structure =
    hasErrors(analysis.outline.notices) ||
    analysis.outline.sections.some(
      (s) => hasErrors(s.notices) || s.chapters.some((c) => hasErrors(c.notices)),
    )
  return {
    conflicts: analysis.items.filter(isPendingConflict).length,
    errors: analysis.items.filter((i) => i.included && hasErrors(i.notices)).length,
    structure,
  }
}

/** Se puede aplicar: hay algo incluido (o un orden aceptado) y nada lo impide. */
export function canApply(analysis: SyncAnalysis, orderAccepted = false): boolean {
  const b = blockers(analysis)
  const reorders = orderAccepted && (analysis.reorder?.length ?? 0) > 0
  return (analysis.summary.included > 0 || reorders) && b.conflicts === 0 && b.errors === 0 && !b.structure
}

/** Cuantos libros y capitulos existentes cambian de lugar con el orden propuesto. */
export function reorderCounts(changes: OrderChange[] = []) {
  let books = 0
  let chapters = 0
  for (const change of changes) {
    const before = change.current.map((e) => e.id)
    const after = change.proposed.filter((e) => e.id !== null).map((e) => e.id)
    const moved = after.filter((id, i) => before[i] !== id).length
    if (change.kind === 'BOOK') books += moved
    else chapters += moved
  }
  return { books, chapters }
}

/** Mismo orden propuesto (para saber si la aceptacion anterior sigue valiendo: el back la descarta si no). */
export function sameReorder(a: OrderChange[] = [], b: OrderChange[] = []): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Cuantos capitulos se crean y cuantos se actualizan al aplicar (para la confirmacion). */
export function applyCounts(analysis: SyncAnalysis) {
  const chapters = analysis.items.filter((i) => i.kind === 'CHAPTER' && i.included)
  return {
    created: chapters.filter((i) => i.status === 'NEW').length,
    updated: chapters.filter((i) => i.status !== 'NEW').length,
  }
}

export const STATUS_COLOR: Record<ItemStatus, string> = {
  NEW: 'positive',
  MODIFIED: 'info',
  UNCHANGED: 'grey-7',
  ABSENT: 'warning',
  CONFLICT: 'negative',
}

export const STATUS_ICON: Record<ItemStatus, string> = {
  NEW: 'add_circle',
  MODIFIED: 'edit',
  UNCHANGED: 'check',
  ABSENT: 'help_outline',
  CONFLICT: 'report',
}

/**
 * Reemplaza en un documento Tiptap las imagenes nuevas (aun no subidas al almacenamiento) por las copias locales del
 * navegador, para verlas en la comparacion. Las demas quedan como estan.
 */
export function withLocalImages(doc: unknown, local: Map<string, string>): unknown {
  if (local.size === 0 || doc === null || typeof doc !== 'object') return doc
  if (Array.isArray(doc)) return doc.map((d) => withLocalImages(d, local))
  const node = doc as { type?: string; attrs?: { src?: unknown }; content?: unknown[] }
  let result: Record<string, unknown> = node as Record<string, unknown>
  if (node.type === 'image' && typeof node.attrs?.src === 'string') {
    const url = localImageUrl(node.attrs.src, local)
    if (url !== node.attrs.src) result = { ...node, attrs: { ...node.attrs, src: url } }
  }
  if (Array.isArray(node.content)) result = { ...result, content: withLocalImages(node.content, local) }
  return result
}

/** La copia local de una imagen nueva de la sincronizacion (aun no subida), o la misma URL si no hay copia. */
export function localImageUrl(src: string, local: Map<string, string>): string {
  const match = /chapters\/sync\/([0-9a-f]{64})\.[a-z]+$/.exec(src)
  return (match ? local.get(match[1] as string) : undefined) ?? src
}
