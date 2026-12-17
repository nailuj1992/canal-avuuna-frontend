import type { AxiosInstance } from 'axios'
import type { ApiEnvelope } from 'src/types/api'
import type { SyncSessionInfo } from 'src/types/sync'
import type { ExtractedImage, ManuscriptBlock, ManuscriptLimits } from './manuscript'

/** Tamaño maximo (JSON) de un envio de bloques: por debajo del limite del back (4 MB). */
export const MAX_CHUNK_JSON = 3 * 1024 * 1024
const RETRIES = 4

export interface UploadProgress {
  phase: 'blocks' | 'images'
  done: number
  total: number
}

/** Parte los bloques en envios con como mucho maxBlocksPerChunk bloques y MAX_CHUNK_JSON bytes de JSON. */
export function chunkBlocks(blocks: ManuscriptBlock[], limits: ManuscriptLimits, maxJson = MAX_CHUNK_JSON) {
  const chunks: ManuscriptBlock[][] = []
  let current: ManuscriptBlock[] = []
  let size = 0
  const encoder = new TextEncoder()
  for (const block of blocks) {
    const bytes = encoder.encode(JSON.stringify(block)).length + 1
    if (current.length > 0 && (current.length >= limits.maxBlocksPerChunk || size + bytes > maxJson)) {
      chunks.push(current)
      current = []
      size = 0
    }
    current.push(block)
    size += bytes
  }
  if (current.length > 0) chunks.push(current)
  return chunks
}

function retryable(error: unknown): boolean {
  const e = error as { response?: { status?: number }; code?: string }
  if (e.code === 'ERR_CANCELED') return false
  const status = e.response?.status
  return status === undefined || status >= 500 || status === 429
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(new DOMException('Aborted', 'AbortError'))
      },
      { once: true },
    )
  })

/** Reintenta fallos de red, 5xx y 429 con espera creciente. Los errores de validacion (4xx) no se reintentan. */
export async function withRetry<T>(call: () => Promise<T>, signal: AbortSignal, delay = 800): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call()
    } catch (e) {
      if (signal.aborted || attempt >= RETRIES || !retryable(e)) throw e
      await sleep(delay * 2 ** attempt, signal)
    }
  }
}

/**
 * Envia el manuscrito a una sesion: primero las imagenes (el back necesita tenerlas para validar las referencias),
 * luego los bloques por partes. Retoma una subida a medias: se salta los envios que el back ya tiene (nextChunk) y
 * reenviar una imagen ya guardada no hace nada.
 */
export async function uploadManuscript(
  api: AxiosInstance,
  session: SyncSessionInfo,
  blocks: ManuscriptBlock[],
  images: ExtractedImage[],
  limits: ManuscriptLimits,
  onProgress: (progress: UploadProgress) => void,
  signal: AbortSignal,
  retryDelay?: number,
): Promise<SyncSessionInfo> {
  let current = session
  const base = `/api/admin/sync/sessions/${session.id}`
  for (let i = 0; i < images.length; i++) {
    onProgress({ phase: 'images', done: i, total: images.length })
    const image = images[i] as ExtractedImage
    const { data } = await withRetry(
      () =>
        api.put<ApiEnvelope<SyncSessionInfo>>(`${base}/images/${image.sha256}`, image.data, {
          headers: { 'Content-Type': 'application/octet-stream' },
          signal,
        }),
      signal,
      retryDelay,
    )
    current = data.data
  }
  onProgress({ phase: 'images', done: images.length, total: images.length })
  const chunks = chunkBlocks(blocks, limits)
  for (let index = current.nextChunk; index < chunks.length; index++) {
    onProgress({ phase: 'blocks', done: index, total: chunks.length })
    const chunk = chunks[index] as ManuscriptBlock[]
    const { data } = await withRetry(
      () =>
        api.put<ApiEnvelope<SyncSessionInfo>>(
          `${base}/chunks/${index}`,
          { firstSeq: chunk[0]?.seq ?? 0, blocks: chunk },
          { signal },
        ),
      signal,
      retryDelay,
    )
    current = data.data
  }
  onProgress({ phase: 'blocks', done: chunks.length, total: chunks.length })
  return current
}
