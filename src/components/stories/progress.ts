/**
 * Ultimo capitulo leido de cada relato, solo en este navegador (localStorage; no sale del equipo del lector).
 * Si el almacenamiento no esta disponible (modo privado estricto), simplemente no se recuerda.
 */
export interface ReadingProgress {
  bookSlug: string
  chapterSlug: string
  title: string
}

const key = (storySlug: string) => `avuuna:reading:${storySlug}`

export function saveProgress(storySlug: string, progress: ReadingProgress): void {
  try {
    localStorage.setItem(key(storySlug), JSON.stringify(progress))
  } catch {
    // sin almacenamiento: no pasa nada
  }
}

export function loadProgress(storySlug: string): ReadingProgress | null {
  try {
    const raw = localStorage.getItem(key(storySlug))
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<ReadingProgress>
    return typeof value.bookSlug === 'string' && typeof value.chapterSlug === 'string' && typeof value.title === 'string'
      ? { bookSlug: value.bookSlug, chapterSlug: value.chapterSlug, title: value.title }
      : null
  } catch {
    return null
  }
}
