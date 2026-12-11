import type { JSONContent } from '@tiptap/core'

/** Misma regla que el back (StoryText): minusculas, numeros y guiones simples, maximo 80. */
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const isSlug = (value: string) => value.length <= 80 && SLUG_PATTERN.test(value)

/** "Capítulo 1: El despertar" -> "capitulo-1-el-despertar". */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')
}

/** Igual que el contador del back (TiptapDocument): palabras con letras o numeros. */
const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu
export const countWords = (text: string) => (text.match(WORD) ?? []).length

/** ~230 palabras por minuto, minimo 1. */
export const readingMinutes = (words: number) => Math.max(1, Math.round(words / 230))

export const EMPTY_DOC: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] }

const ROMAN: [number, string][] = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]

export function toRoman(value: number): string {
  let rest = value
  let out = ''
  for (const [n, s] of ROMAN) {
    while (rest >= n) {
      out += s
      rest -= n
    }
  }
  return out
}

/** "Prólogo", "Libro III", "Epílogo": los libros se numeran por su orden entre los de tipo BOOK. */
export function bookNumbers<T extends { kind: string }>(books: T[]): Map<T, number> {
  const numbers = new Map<T, number>()
  let n = 0
  for (const book of books) {
    if (book.kind === 'BOOK') numbers.set(book, ++n)
  }
  return numbers
}
