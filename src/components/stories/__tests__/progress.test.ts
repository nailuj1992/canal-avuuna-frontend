import { beforeEach, describe, expect, it } from 'vitest'
import { loadProgress, saveProgress } from '../progress'

/** localStorage en memoria (las pruebas corren en Node). */
function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  }
}

describe('reading progress', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', { value: memoryStorage(), configurable: true })
  })

  it('stores only where the chapter is, never its title (shown later in the chosen language)', () => {
    saveProgress('argus', { bookSlug: 'libro-1', chapterSlug: 'el-eco' })
    expect(JSON.parse(localStorage.getItem('avuuna:reading:argus')!)).toEqual({
      bookSlug: 'libro-1',
      chapterSlug: 'el-eco',
    })
    expect(loadProgress('argus')).toEqual({ bookSlug: 'libro-1', chapterSlug: 'el-eco' })
  })

  it('keeps reading progress saved by older versions, ignoring the stored title', () => {
    localStorage.setItem(
      'avuuna:reading:argus',
      JSON.stringify({ bookSlug: 'libro-1', chapterSlug: 'el-eco', title: 'The Echo of a Promise' }),
    )
    expect(loadProgress('argus')).toEqual({ bookSlug: 'libro-1', chapterSlug: 'el-eco' })
  })

  it('ignores missing or malformed entries', () => {
    expect(loadProgress('none')).toBeNull()
    localStorage.setItem('avuuna:reading:bad', '{not json')
    expect(loadProgress('bad')).toBeNull()
    localStorage.setItem('avuuna:reading:partial', JSON.stringify({ bookSlug: 'x' }))
    expect(loadProgress('partial')).toBeNull()
  })
})
