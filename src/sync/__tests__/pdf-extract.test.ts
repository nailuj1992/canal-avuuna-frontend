import { describe, expect, it } from 'vitest'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { ExtractError, type ManuscriptBlock, type ManuscriptLimits } from '../manuscript'
import { extractPdf, type PdfImageItem, type PdfOutlineEntry, type PdfPage, type PdfSource, type PdfTextItem } from '../pdf-layout'
import { openPdf, type PdfLib } from '../pdf-source'
import { buildPdf, type FixtureLine } from './pdf-fixture'

const LIMITS: ManuscriptLimits = {
  maxBlocks: 10_000,
  maxBlocksPerChunk: 5_000,
  maxTextLength: 1_000_000,
  maxBlockText: 50_000,
  maxRunsPerBlock: 2_000,
  maxImages: 10,
  maxImageBytes: 1_000_000,
  maxTotalImageBytes: 5_000_000,
  maxChapters: 3_000,
  maxOpenSessions: 3,
}

/** Linea de texto: ~5.5 pt por caracter (como Helvetica 11). */
function item(str: string, y: number, options: Partial<PdfTextItem> = {}): PdfTextItem {
  const size = options.size ?? 11
  return { str, x: 72, y, width: str.length * size * 0.5, size, bold: false, italic: false, ...options }
}

/** Una linea que llega al margen derecho (468 pt de ancho, de 72 a 540). */
function full(str: string, y: number, options: Partial<PdfTextItem> = {}): PdfTextItem {
  return item(str, y, { width: 468, ...options })
}

function page(number: number, items: PdfTextItem[], images: PdfImageItem[] = []): PdfPage {
  return { number, width: 612, height: 792, items, images, rotatedItems: 0 }
}

function source(pages: PdfPage[], outline: PdfOutlineEntry[] = []): PdfSource {
  return {
    numPages: pages.length,
    outline: () => Promise.resolve(outline),
    page: (n) => Promise.resolve(pages[n - 1] as PdfPage),
    destroy: () => Promise.resolve(),
  }
}

const text = (b: ManuscriptBlock) => b.runs.map((r) => r.text).join('')

/** Cuerpo de relleno para que el tamaño de letra y el interlineado normales sean los del texto. */
function filler(from: number, lines: number, y0 = 700): PdfTextItem[] {
  return Array.from({ length: lines }, (_, i) =>
    i === lines - 1 ? item(`Final del relleno ${from}.`, y0 - i * 14) : full(`Relleno de texto ${from + i} sin punto`, y0 - i * 14),
  )
}

async function extract(pages: PdfPage[], outline: PdfOutlineEntry[] = [], limits = LIMITS) {
  return extractPdf(source(pages, outline), { limits })
}

describe('pdf layout', () => {
  it('rebuilds paragraphs from line spacing, joining lines and hyphenated words', async () => {
    const result = await extract([
      page(1, [
        full('La niebla cubria el valle cuando el', 700),
        full('viajero llego al puente. Nadie lo es-', 686),
        item('peraba aquella noche.', 672),
        item('Otro parrafo empieza aqui.', 645),
        ...filler(1, 6, 610),
      ]),
    ])
    expect(text(result.blocks[0] as ManuscriptBlock)).toBe(
      'La niebla cubria el valle cuando el viajero llego al puente. Nadie lo esperaba aquella noche.',
    )
    expect(text(result.blocks[1] as ManuscriptBlock)).toBe('Otro parrafo empieza aqui.')
    expect(result.blocks[0]?.page).toBe(1)
    expect(result.blocks[0]?.relativeSize).toBe(1)
  })

  it('splits paragraphs by first-line indentation and short dialogue lines without extra spacing', async () => {
    const result = await extract([
      page(1, [
        item('Primer parrafo con sangria que sigue', 700, { x: 90, width: 450 }),
        item('en la linea de abajo.', 686),
        item('Segundo parrafo, tambien con sangria.', 672, { x: 90 }),
        item('—Hola —dijo.', 658),
        item('—Adios.', 644),
        ...filler(1, 8, 630),
      ]),
    ])
    expect(result.blocks.slice(0, 4).map(text)).toEqual([
      'Primer parrafo con sangria que sigue en la linea de abajo.',
      'Segundo parrafo, tambien con sangria.',
      '—Hola —dijo.',
      '—Adios.',
    ])
  })

  it('continues a paragraph across pages only when the page ends mid-sentence on a full line', async () => {
    const result = await extract([
      page(1, [...filler(1, 40, 700), full('y la frase sigue en la pagina siguiente', 140)]),
      page(2, [item('donde termina.', 700), item('Nuevo parrafo.', 673), ...filler(50, 40, 646)]),
      page(3, [...filler(100, 40, 700)]),
    ])
    const texts = result.blocks.map(text)
    expect(texts).toContain('y la frase sigue en la pagina siguiente donde termina.')
    expect(texts).toContain('Nuevo parrafo.')
  })

  it('removes running headers, footers and page numbers but keeps chapter headings', async () => {
    const pages = Array.from({ length: 6 }, (_, i) =>
      page(i + 1, [
        item('El libro de las pruebas', 760, { size: 9 }),
        ...(i === 3 ? [item('Capitulo 2', 700, { size: 18 })] : []),
        ...filler(i * 100, 30, 670),
        item(String(i + 1), 40, { size: 9 }),
      ]),
    )
    const result = await extract(pages)
    const texts = result.blocks.map(text)
    expect(texts).not.toContain('El libro de las pruebas')
    expect(texts.some((t) => /^\d+$/.test(t))).toBe(false)
    expect(texts).toContain('Capitulo 2')
    expect(result.warnings.RUNNING_LINES_REMOVED).toBe(12)
  })

  it('marks headings from the outline, size, centering and the page break before a chapter', async () => {
    const result = await extract(
      [
        page(1, [...filler(1, 40, 700)]),
        page(2, [...filler(50, 10, 700)]),
        page(3, [
          item('CAPITULO II', 700, { size: 18, x: 250, width: 112 }),
          item('El regreso', 670, { size: 14, bold: true }),
          ...filler(100, 30, 640),
        ]),
      ],
      [
        { page: 3, y: 718, title: 'CAPITULO II', depth: 0 },
        { page: 3, y: 688, title: 'El regreso', depth: 1 },
      ],
    )
    const heading = result.blocks.find((b) => text(b) === 'CAPITULO II') as ManuscriptBlock
    expect(heading.outlineLevel).toBe(0)
    expect(heading.relativeSize).toBe(1.64)
    expect(heading.align).toBe('center')
    expect(heading.pageBreakBefore).toBe(true)
    const subtitle = result.blocks.find((b) => text(b) === 'El regreso') as ManuscriptBlock
    expect(subtitle.outlineLevel).toBe(1)
    expect(subtitle.runs[0]?.bold).toBe(true)
    expect(subtitle.pageBreakBefore).toBe(false)
    // Una pagina llena no marca salto.
    expect(result.blocks.filter((b) => b.pageBreakBefore)).toHaveLength(1)
  })

  it('places images between lines, skips decorations and reports scanned pages', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
    const image = (y: number, side: number): PdfImageItem => ({
      x: 100,
      y,
      width: side,
      height: side,
      encode: () => Promise.resolve({ data: png, contentType: 'image/png' }),
    })
    const result = await extract([
      page(1, [item('Antes de la imagen.', 700), item('Despues de la imagen.', 400), ...filler(1, 20, 373)], [
        image(450, 200),
        image(300, 10),
      ]),
      page(2, [], [{ ...image(0, 612), height: 792 }]),
      page(3, [...filler(100, 30, 700)]),
    ])
    expect(result.blocks.slice(0, 3).map((b) => b.type)).toEqual(['PARAGRAPH', 'IMAGE', 'PARAGRAPH'])
    expect(result.images).toHaveLength(1)
    expect(result.blocks[1]?.imageSha256).toBe(result.images[0]?.sha256)
    expect(result.warnings.SCANNED_PAGES).toBe(1)
  })

  it('turns bullets into list items', async () => {
    const result = await extract([page(1, [item('• Primera cosa', 700), item('• Segunda cosa', 673), ...filler(1, 10, 646)])])
    expect(result.blocks[0]?.type).toBe('LIST_ITEM')
    expect(text(result.blocks[0] as ManuscriptBlock)).toBe('Primera cosa')
    expect(result.blocks[0]?.list).toEqual({ ordered: false, level: 0, start: null })
  })

  it('applies resource limits and cancellation', async () => {
    const pages = [page(1, filler(1, 10)), page(2, filler(20, 10))]
    await expect(extractPdf(source(pages), { limits: LIMITS, maxPages: 1 })).rejects.toMatchObject({
      code: 'TOO_MANY_PAGES',
    })
    await expect(extract(pages, [], { ...LIMITS, maxTextLength: 50 })).rejects.toMatchObject({ code: 'TOO_MUCH_TEXT' })
    await expect(extract(pages, [], { ...LIMITS, maxBlocks: 1 })).rejects.toMatchObject({ code: 'TOO_MANY_BLOCKS' })
    const controller = new AbortController()
    controller.abort()
    await expect(extractPdf(source(pages), { limits: LIMITS, signal: controller.signal })).rejects.toMatchObject({
      code: 'CANCELLED',
    })
    await expect(extract([page(1, [], [])])).rejects.toBeInstanceOf(ExtractError)
  })
})

describe('pdf source (pdf.js)', () => {
  const lib = pdfjs as unknown as PdfLib

  async function read(pages: FixtureLine[][], outline: Parameters<typeof buildPdf>[1] = []) {
    const pdf = await openPdf(lib, buildPdf(pages, outline), { encode: null, maxImageBytes: LIMITS.maxImageBytes })
    try {
      return await extractPdf(pdf, { limits: LIMITS })
    } finally {
      await pdf.destroy()
    }
  }

  const body = (from: number, lines: number, y0 = 700): FixtureLine[] =>
    Array.from({ length: lines }, (_, i) => ({ text: `Linea de cuerpo numero ${from + i} del texto.`, y: y0 - i * 27 }))

  it('reads text, accents, bold and the outline from a real PDF', async () => {
    const result = await read(
      [
        [
          { text: 'PRÓLOGO', y: 700, size: 20, bold: true },
          { text: 'La niña miró el río — y sonrió.', y: 660 },
          // Una pagina que termina antes: el capitulo siguiente empieza en pagina nueva.
          ...body(1, 6, 633),
        ],
        [{ text: 'Capítulo 1: El camino', y: 700, size: 20, bold: true }, ...body(100, 20, 660)],
      ],
      [
        { title: 'PRÓLOGO', page: 1, y: 720 },
        { title: 'Capítulo 1: El camino', page: 2, y: 720 },
      ],
    )
    const prologue = result.blocks[0] as ManuscriptBlock
    expect(text(prologue)).toBe('PRÓLOGO')
    expect(prologue.outlineLevel).toBe(0)
    expect(prologue.runs[0]?.bold).toBe(true)
    expect(text(result.blocks[1] as ManuscriptBlock)).toBe('La niña miró el río — y sonrió.')
    expect(result.blocks[1]?.runs[0]?.bold).toBe(false)
    const chapter = result.blocks.find((b) => text(b) === 'Capítulo 1: El camino') as ManuscriptBlock
    expect(chapter.outlineLevel).toBe(0)
    expect(chapter.page).toBe(2)
    expect(chapter.pageBreakBefore).toBe(true)
  })

  it('rejects files that are not PDFs', async () => {
    await expect(
      openPdf(lib, new TextEncoder().encode('no es un pdf'), { encode: null, maxImageBytes: 1 }),
    ).rejects.toMatchObject({ code: 'NOT_PDF' })
  })
})
