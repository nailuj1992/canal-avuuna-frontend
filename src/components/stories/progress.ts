/**
 * Ultimo capitulo leido de cada relato, solo en este navegador (localStorage; no sale del equipo del lector).
 * Si el almacenamiento no esta disponible (modo privado estricto), simplemente no se recuerda.
 *
 * Solo se guarda donde esta el capitulo, no su titulo: la pagina del relato lo muestra en el idioma elegido en ese
 * momento. (Lo guardado por versiones anteriores, con titulo, se sigue leyendo; el titulo se ignora.)
 */
export interface ReadingProgress {
  bookSlug: string
  chapterSlug: string
}

const key = (storySlug: string) => `avuuna:reading:${storySlug}`

export function saveProgress(storySlug: string, progress: ReadingProgress): void {
  try {
    localStorage.setItem(key(storySlug), JSON.stringify({ bookSlug: progress.bookSlug, chapterSlug: progress.chapterSlug }))
  } catch {
    // sin almacenamiento: no pasa nada
  }
}

export function loadProgress(storySlug: string): ReadingProgress | null {
  try {
    const raw = localStorage.getItem(key(storySlug))
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<ReadingProgress>
    return typeof value.bookSlug === 'string' && typeof value.chapterSlug === 'string'
      ? { bookSlug: value.bookSlug, chapterSlug: value.chapterSlug }
      : null
  } catch {
    return null
  }
}
