import { ExtractError } from './manuscript'
import type { PdfImageItem, PdfOutlineEntry, PdfPage, PdfSource, PdfTextItem } from './pdf-layout'

/**
 * Lee un PDF con pdf.js (que analiza el archivo en su propio Web Worker) y entrega cada pagina como texto con su
 * posicion, imagenes y el indice. Solo se usa lo necesario de pdf.js: se recibe la biblioteca por parametro, asi la
 * pagina la carga cuando hace falta (no pesa en el resto del sitio) y las pruebas pueden usar la version para Node.
 */

/** Lo que se usa de pdf.js. */
export interface PdfLib {
  getDocument(params: Record<string, unknown>): { promise: Promise<PdfDocument>; destroy(): Promise<void> }
  OPS: Record<string, number>
}

interface PdfDocument {
  numPages: number
  getPage(n: number): Promise<PdfPageProxy>
  getOutline(): Promise<OutlineNode[] | null>
  getDestination(id: string): Promise<unknown[] | null>
  getPageIndex(ref: unknown): Promise<number>
}

interface OutlineNode {
  title: string
  dest: string | unknown[] | null
  items: OutlineNode[]
}

interface PdfPageProxy {
  view: number[]
  getTextContent(params?: Record<string, unknown>): Promise<{ items: unknown[] }>
  getOperatorList(): Promise<{ fnArray: number[]; argsArray: unknown[][] }>
  commonObjs: { has(id: string): boolean; get(id: string): unknown }
  objs: { has(id: string): boolean; get(id: string): unknown }
  cleanup(): boolean
}

interface RawTextItem {
  str: string
  transform: number[]
  width: number
  fontName: string
}

/** Imagen ya decodificada por pdf.js. */
interface RawImage {
  width: number
  height: number
  kind?: number
  data?: Uint8Array | Uint8ClampedArray
  bitmap?: ImageBitmap
}

/** Convierte una imagen decodificada a bytes PNG/WebP/JPEG (en el navegador, con OffscreenCanvas). */
export type ImageEncoder = (image: RawImage, maxBytes: number) => Promise<{ data: Uint8Array; contentType: string } | null>

const BOLD = /bold|black|heavy|semibold|demi/i
const ITALIC = /italic|oblique/i
/** Tamaño maximo del lado de una imagen convertida (como en el DOCX). */
const MAX_IMAGE_SIDE = 2400

type Matrix = [number, number, number, number, number, number]

function multiply(m: Matrix, n: number[]): Matrix {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = n
  return [
    a * m[0] + b * m[2],
    a * m[1] + b * m[3],
    c * m[0] + d * m[2],
    c * m[1] + d * m[3],
    e * m[0] + f * m[2] + m[4],
    e * m[1] + f * m[3] + m[5],
  ]
}

function fontStyle(page: PdfPageProxy, fontName: string): { bold: boolean; italic: boolean } {
  try {
    if (!page.commonObjs.has(fontName)) return { bold: false, italic: false }
    const font = page.commonObjs.get(fontName) as { name?: string; bold?: boolean; italic?: boolean; black?: boolean }
    const name = font.name ?? ''
    return { bold: !!font.bold || !!font.black || BOLD.test(name), italic: !!font.italic || ITALIC.test(name) }
  } catch {
    return { bold: false, italic: false }
  }
}

/** Posicion de cada imagen dibujada en la pagina, siguiendo las transformaciones del contenido. */
function imagePlacements(
  lib: PdfLib,
  page: PdfPageProxy,
  ops: { fnArray: number[]; argsArray: unknown[][] },
  encode: ImageEncoder | null,
  maxBytes: number,
): PdfImageItem[] {
  const OPS = lib.OPS
  const stack: Matrix[] = []
  let ctm: Matrix = [1, 0, 0, 1, 0, 0]
  const out: PdfImageItem[] = []
  ops.fnArray.forEach((fn, i) => {
    const args = ops.argsArray[i] ?? []
    if (fn === OPS.save) stack.push(ctm)
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm
    else if (fn === OPS.transform) ctm = multiply(ctm, args as number[])
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(ctm)
      if (Array.isArray(args[0])) ctm = multiply(ctm, args[0] as number[])
    } else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      const width = Math.hypot(ctm[0], ctm[1])
      const height = Math.hypot(ctm[2], ctm[3])
      const y = Math.min(ctm[5], ctm[5] + ctm[3])
      const x = Math.min(ctm[4], ctm[4] + ctm[0])
      const ref = args[0]
      out.push({
        x,
        y,
        width,
        height,
        encode: async () => {
          if (!encode) return null
          let image: RawImage | null = null
          if (typeof ref === 'string') {
            const store = ref.startsWith('g_') ? page.commonObjs : page.objs
            image = store.has(ref) ? (store.get(ref) as RawImage) : null
          } else if (ref && typeof ref === 'object') {
            image = ref as RawImage
          }
          return image ? encode(image, maxBytes) : null
        },
      })
    }
  })
  return out
}

/** Abre el PDF. {@code encode}: null para no leer imagenes (por ejemplo, fuera del navegador). */
export async function openPdf(
  lib: PdfLib,
  data: Uint8Array,
  options: { encode: ImageEncoder | null; maxImageBytes: number; signal?: AbortSignal },
): Promise<PdfSource> {
  const head = new TextDecoder('latin1').decode(data.subarray(0, 1024))
  if (!head.includes('%PDF-')) throw new ExtractError('NOT_PDF')
  const task = lib.getDocument({
    data,
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    fontExtraProperties: true,
    stopAtErrors: false,
    enableXfa: false,
    verbosity: 0,
  })
  const abort = () => void task.destroy()
  options.signal?.addEventListener('abort', abort)
  let doc: PdfDocument
  try {
    doc = await task.promise
  } catch (e) {
    options.signal?.removeEventListener('abort', abort)
    if (options.signal?.aborted) throw new ExtractError('CANCELLED')
    const name = (e as { name?: string }).name
    throw new ExtractError(name === 'PasswordException' ? 'PDF_PROTECTED' : 'NOT_PDF', (e as Error).message)
  }

  return {
    numPages: doc.numPages,
    async outline(): Promise<PdfOutlineEntry[]> {
      const nodes = (await doc.getOutline()) ?? []
      const out: PdfOutlineEntry[] = []
      const walk = async (list: OutlineNode[], depth: number) => {
        for (const node of list) {
          if (out.length >= 5000) return
          try {
            const dest = typeof node.dest === 'string' ? await doc.getDestination(node.dest) : node.dest
            if (Array.isArray(dest) && dest[0] !== undefined) {
              const target = dest[0]
              const index = typeof target === 'number' ? target : await doc.getPageIndex(target)
              const top = dest[1] && (dest[1] as { name?: string }).name === 'XYZ' ? dest[3] : null
              out.push({ page: index + 1, y: typeof top === 'number' ? top : null, title: node.title ?? '', depth })
            }
          } catch {
            // Un marcador roto se ignora.
          }
          await walk(node.items ?? [], depth + 1)
        }
      }
      await walk(nodes, 0)
      return out
    },
    async page(n: number): Promise<PdfPage> {
      const page = await doc.getPage(n)
      // La lista de operaciones carga las fuentes (negrita/cursiva) y dice donde estan las imagenes.
      const ops = await page.getOperatorList()
      const content = await page.getTextContent({ includeMarkedContent: false, disableNormalization: false })
      const [x0 = 0, y0 = 0, x1 = 612, y1 = 792] = page.view
      const items: PdfTextItem[] = []
      let rotated = 0
      for (const raw of content.items as RawTextItem[]) {
        if (typeof raw.str !== 'string' || !Array.isArray(raw.transform)) continue
        const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = raw.transform
        if (raw.str.trim() === '') continue
        if (Math.abs(b) > 0.01 || Math.abs(c) > 0.01 || a <= 0 || d <= 0) {
          rotated++
          continue
        }
        const style = fontStyle(page, raw.fontName)
        items.push({ str: raw.str, x: e - x0, y: f - y0, width: raw.width, size: d, ...style })
      }
      const images = imagePlacements(lib, page, ops, options.encode, options.maxImageBytes).map((i) => ({
        ...i,
        x: i.x - x0,
        y: i.y - y0,
      }))
      return { number: n, width: x1 - x0, height: y1 - y0, items, images, rotatedItems: rotated }
    },
    async destroy() {
      options.signal?.removeEventListener('abort', abort)
      await task.destroy()
    },
  }
}

// --------------------------------------------------------------------------------------- imagenes (navegador)

/** Convierte una imagen decodificada por pdf.js a WebP (o PNG), reduciendola hasta que quepa. */
export const canvasImageEncoder: ImageEncoder = async (image, maxBytes) => {
  if (typeof OffscreenCanvas === 'undefined') return null
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(image.width, image.height))
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))
  let source: CanvasImageSource | null = image.bitmap ?? null
  if (!source && image.data) {
    const rgba = toRgba(image)
    if (!rgba) return null
    const full = new OffscreenCanvas(image.width, image.height)
    full.getContext('2d')?.putImageData(new ImageData(rgba, image.width, image.height), 0, 0)
    source = full
  }
  if (!source) return null
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) return null
  context.drawImage(source, 0, 0, width, height)
  for (const quality of [0.9, 0.8, 0.65, 0.5]) {
    for (const type of ['image/webp', 'image/jpeg']) {
      const blob = await canvas.convertToBlob({ type, quality })
      if (blob.type === type && blob.size <= maxBytes) {
        return { data: new Uint8Array(await blob.arrayBuffer()), contentType: type }
      }
    }
  }
  return null
}

/** Pixeles de pdf.js (gris de 1 bit, RGB o RGBA) a RGBA. */
function toRgba(image: RawImage): Uint8ClampedArray<ArrayBuffer> | null {
  const { width, height, kind, data } = image
  if (!data) return null
  const pixels = width * height
  const out = new Uint8ClampedArray(pixels * 4)
  if (kind === 3 && data.length >= pixels * 4) {
    out.set(data.subarray(0, pixels * 4))
  } else if (kind === 2 && data.length >= pixels * 3) {
    for (let i = 0; i < pixels; i++) {
      out[i * 4] = data[i * 3] as number
      out[i * 4 + 1] = data[i * 3 + 1] as number
      out[i * 4 + 2] = data[i * 3 + 2] as number
      out[i * 4 + 3] = 255
    }
  } else if (kind === 1) {
    const rowBytes = Math.ceil(width / 8)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const bit = ((data[y * rowBytes + (x >> 3)] as number) >> (7 - (x & 7))) & 1
        const v = bit ? 255 : 0
        const o = (y * width + x) * 4
        out[o] = v
        out[o + 1] = v
        out[o + 2] = v
        out[o + 3] = 255
      }
    }
  } else {
    return null
  }
  return out
}
