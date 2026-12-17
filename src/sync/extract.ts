import { ExtractError, type ExtractionResult, type ExtractProgress, type ManuscriptLimits } from './manuscript'
import type { WorkerRequest, WorkerResponse } from './docx.worker'

/**
 * Extrae un DOCX en un Web Worker. Cancelar (signal) termina el worker en el acto, aunque este en mitad del trabajo.
 */
export function extractInWorker(
  file: Blob,
  limits: ManuscriptLimits,
  onProgress: (progress: ExtractProgress) => void,
  signal: AbortSignal,
): Promise<ExtractionResult> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new ExtractError('CANCELLED'))
      return
    }
    const worker = new Worker(new URL('./docx.worker.ts', import.meta.url), { type: 'module' })
    const finish = () => {
      signal.removeEventListener('abort', abort)
      worker.terminate()
    }
    const abort = () => {
      finish()
      reject(new ExtractError('CANCELLED'))
    }
    signal.addEventListener('abort', abort)
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data
      if (message.type === 'progress') onProgress(message.progress)
      else if (message.type === 'done') {
        finish()
        resolve(message.result)
      } else {
        finish()
        reject(new ExtractError(message.code))
      }
    }
    worker.onerror = () => {
      finish()
      reject(new ExtractError('UNEXPECTED'))
    }
    file.arrayBuffer().then(
      (data) => {
        if (signal.aborted) return
        try {
          // Copia plana: un objeto reactivo (Proxy de Vue) no se puede enviar a un worker.
          const plain: ManuscriptLimits = JSON.parse(JSON.stringify(limits)) as ManuscriptLimits
          worker.postMessage({ type: 'extract', data, limits: plain } satisfies WorkerRequest, [data])
        } catch {
          finish()
          reject(new ExtractError('UNEXPECTED'))
        }
      },
      () => {
        finish()
        reject(new ExtractError('READ_FAILED'))
      },
    )
  })
}

/** Huella SHA-256 (hex) del archivo, para reconocer una sesion del mismo documento. */
export async function fileSha256(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
