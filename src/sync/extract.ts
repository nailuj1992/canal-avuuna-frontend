import {
  ARCHIVE_LIMITS,
  detectFormat,
  ExtractError,
  type ExtractionResult,
  type ExtractProgress,
  type ManuscriptFormat,
  type ManuscriptLimits,
} from './manuscript'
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

/** Formato del archivo por su contenido (null si no es DOCX ni PDF). */
export async function fileFormat(file: Blob): Promise<ManuscriptFormat | null> {
  return detectFormat(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))
}

/**
 * Extrae un PDF. pdf.js analiza el archivo en su propio Web Worker; aqui solo se ordena el texto de cada pagina (poco
 * trabajo, pagina por pagina, sin bloquear la pagina). pdf.js se carga solo al leer un PDF.
 */
export async function extractPdfFile(
  file: Blob,
  limits: ManuscriptLimits,
  onProgress: (progress: ExtractProgress) => void,
  signal: AbortSignal,
): Promise<ExtractionResult> {
  if (file.size > ARCHIVE_LIMITS.maxFileBytes) throw new ExtractError('FILE_TOO_LARGE')
  const [pdfjs, worker, layout, reader] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    import('./pdf-layout'),
    import('./pdf-source'),
  ]).catch(() => {
    throw new ExtractError('UNEXPECTED', 'pdf.js')
  })
  if (signal.aborted) throw new ExtractError('CANCELLED')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const data = new Uint8Array(await file.arrayBuffer())
  const source = await reader.openPdf(pdfjs as unknown as Parameters<typeof reader.openPdf>[0], data, {
    encode: reader.canvasImageEncoder,
    maxImageBytes: limits.maxImageBytes,
    signal,
  })
  try {
    return await layout.extractPdf(source, {
      limits,
      onProgress,
      signal,
      maxPages: limits.maxPages ?? layout.DEFAULT_MAX_PAGES,
    })
  } catch (e) {
    if (signal.aborted) throw new ExtractError('CANCELLED')
    throw e instanceof ExtractError ? e : new ExtractError('UNEXPECTED', (e as Error).message)
  } finally {
    void source.destroy()
  }
}

/** Huella SHA-256 (hex) del archivo, para reconocer una sesion del mismo documento. */
export async function fileSha256(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
