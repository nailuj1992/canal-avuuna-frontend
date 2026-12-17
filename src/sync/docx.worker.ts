/// <reference lib="webworker" />
/**
 * Extrae un DOCX fuera del hilo principal (la pagina sigue respondiendo con documentos grandes). Mensajes:
 * entrada { type: 'extract', data, limits }; salida 'progress', 'done' (bloques, imagenes con sus bytes transferidos)
 * o 'error' (codigo). Para cancelar, la pagina termina el worker.
 */
import { extractDocx } from './docx-extract'
import { ExtractError, type ExtractProgress, type ExtractionResult, type ManuscriptLimits } from './manuscript'

export type WorkerRequest = { type: 'extract'; data: ArrayBuffer; limits: ManuscriptLimits }
export type WorkerResponse =
  | { type: 'progress'; progress: ExtractProgress }
  | { type: 'done'; result: ExtractionResult }
  | { type: 'error'; code: string }

const scope = self as unknown as DedicatedWorkerGlobalScope

/** Convierte una imagen a WebP (o JPEG) con OffscreenCanvas, bajando la calidad hasta que quepa. */
async function convertImage(data: Uint8Array, maxBytes: number) {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return null
  try {
    const bitmap = await createImageBitmap(new Blob([data as Uint8Array<ArrayBuffer>]))
    let { width, height } = bitmap
    const maxSide = 2400
    if (Math.max(width, height) > maxSide) {
      const scale = maxSide / Math.max(width, height)
      width = Math.round(width * scale)
      height = Math.round(height * scale)
    }
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    for (const quality of [0.9, 0.8, 0.65, 0.5]) {
      for (const type of ['image/webp', 'image/jpeg']) {
        const blob = await canvas.convertToBlob({ type, quality })
        if (blob.type === type && blob.size <= maxBytes) {
          return { data: new Uint8Array(await blob.arrayBuffer()), contentType: type }
        }
      }
    }
  } catch {
    // Formato que el navegador no sabe leer (EMF, WMF, TIFF...): se omite con un aviso.
  }
  return null
}

scope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data
  if (request?.type !== 'extract') return
  try {
    let last = 0
    const result = await extractDocx(new Uint8Array(request.data), {
      limits: request.limits,
      convertImage,
      onProgress: (progress) => {
        const now = Date.now()
        if (now - last < 100 && progress.done !== progress.total) return
        last = now
        scope.postMessage({ type: 'progress', progress } satisfies WorkerResponse)
      },
    })
    scope.postMessage({ type: 'done', result } satisfies WorkerResponse, {
      transfer: result.images.map((i) => i.data.buffer as ArrayBuffer),
    })
  } catch (e) {
    const code = e instanceof ExtractError ? e.code : 'UNEXPECTED'
    scope.postMessage({ type: 'error', code } satisfies WorkerResponse)
  }
}
