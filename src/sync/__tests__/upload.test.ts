import type { AxiosInstance } from 'axios'
import { describe, expect, it } from 'vitest'
import type { ManuscriptBlock, ManuscriptLimits } from '../manuscript'
import { chunkBlocks, uploadManuscript } from '../upload'
import type { SyncSessionInfo } from 'src/types/sync'

const limits = { maxBlocksPerChunk: 3 } as ManuscriptLimits

const block = (seq: number, text = 'texto'): ManuscriptBlock => ({
  seq,
  type: 'PARAGRAPH',
  runs: [{ text, bold: false, italic: false, underline: false, strike: false }],
  styleId: null,
  styleName: null,
  outlineLevel: null,
  align: null,
  relativeSize: null,
  pageBreakBefore: false,
  quote: false,
  list: null,
  imageSha256: null,
  imageAlt: null,
  page: null,
  anchor: null,
  warnings: [],
})

const session = (nextChunk = 0) => ({ id: 's1', nextChunk }) as SyncSessionInfo

function fakeApi(failures: Record<string, number[]> = {}) {
  const calls: string[] = []
  const api = {
    put(url: string, body: unknown) {
      calls.push(url)
      const queue = failures[url]
      if (queue && queue.length > 0) {
        const status = queue.shift() as number
        return Promise.reject(status === 0 ? { code: 'ERR_NETWORK' } : { response: { status } })
      }
      const chunk = /chunks\/(\d+)$/.exec(url)
      const next = chunk ? Number(chunk[1]) + 1 : 0
      void body
      return Promise.resolve({ data: { data: { id: 's1', nextChunk: next } } })
    },
  }
  return { api: api as unknown as AxiosInstance, calls }
}

describe('chunkBlocks', () => {
  it('splits by count and by JSON size', () => {
    const blocks = Array.from({ length: 7 }, (_, i) => block(i))
    expect(chunkBlocks(blocks, limits).map((c) => c.length)).toEqual([3, 3, 1])
    const big = [block(0, 'x'.repeat(500)), block(1, 'y'.repeat(500)), block(2)]
    expect(chunkBlocks(big, { maxBlocksPerChunk: 100 } as ManuscriptLimits, 1500).map((c) => c.length)).toEqual([
      1, 2,
    ])
  })
})

describe('uploadManuscript', () => {
  const blocks = Array.from({ length: 7 }, (_, i) => block(i))
  const images = [{ sha256: 'a'.repeat(64), contentType: 'image/png', data: new Uint8Array([1]) }]

  it('sends images first, then the chunks in order', async () => {
    const { api, calls } = fakeApi()
    const result = await uploadManuscript(api, session(), blocks, images, limits, () => {}, new AbortController().signal)
    expect(calls).toEqual([
      `/api/admin/sync/sessions/s1/images/${'a'.repeat(64)}`,
      '/api/admin/sync/sessions/s1/chunks/0',
      '/api/admin/sync/sessions/s1/chunks/1',
      '/api/admin/sync/sessions/s1/chunks/2',
    ])
    expect(result.nextChunk).toBe(3)
  })

  it('resumes from the chunk the server is waiting for', async () => {
    const { api, calls } = fakeApi()
    await uploadManuscript(api, session(2), blocks, [], limits, () => {}, new AbortController().signal)
    expect(calls).toEqual(['/api/admin/sync/sessions/s1/chunks/2'])
  })

  it('retries network errors, 5xx and 429 but not validation errors', async () => {
    const { api, calls } = fakeApi({ '/api/admin/sync/sessions/s1/chunks/1': [0, 503, 429] })
    await uploadManuscript(api, session(), blocks, [], limits, () => {}, new AbortController().signal, 1)
    expect(calls.filter((c) => c.endsWith('/chunks/1'))).toHaveLength(4)

    const failing = fakeApi({ '/api/admin/sync/sessions/s1/chunks/0': [400] })
    await expect(
      uploadManuscript(failing.api, session(), blocks, [], limits, () => {}, new AbortController().signal, 1),
    ).rejects.toEqual({ response: { status: 400 } })
    expect(failing.calls).toHaveLength(1)
  })
})
