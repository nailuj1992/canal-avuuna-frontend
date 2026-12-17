import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { extractDocx } from '../docx-extract'
import { ExtractError, type ManuscriptLimits } from '../manuscript'
import { docx, image, p, PNG, r } from './docx-fixture'

const LIMITS: ManuscriptLimits = {
  maxBlocks: 300_000,
  maxBlocksPerChunk: 5_000,
  maxTextLength: 40_000_000,
  maxBlockText: 50_000,
  maxRunsPerBlock: 2_000,
  maxImages: 400,
  maxImageBytes: 5 * 1024 * 1024,
  maxTotalImageBytes: 80 * 1024 * 1024,
  maxChapters: 3_000,
  maxOpenSessions: 3,
}

const extract = (data: Uint8Array, limits: Partial<ManuscriptLimits> = {}) =>
  extractDocx(data, { limits: { ...LIMITS, ...limits } })

const text = (b: { runs: { text: string }[] }) => b.runs.map((x) => x.text).join('')

async function failure(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (e) {
    expect(e).toBeInstanceOf(ExtractError)
    return (e as ExtractError).code
  }
  throw new Error('expected a failure')
}

describe('extractDocx', () => {
  it('reads headings, styles and sizes like a Google Docs export', async () => {
    const result = await extract(
      docx(
        p(r('Una saga'), 'Title') +
          p(r('Prólogo'), 'Heading1') +
          p(r('Libro I — Primer libro'), 'Heading1') +
          p(r('Capítulo 1 — Comienzo'), 'Heading2') +
          p(r('Un parrafo normal.')) +
          p(r('Por nombre'), 'Ttulo3'),
      ),
    )
    const [title, prologue, book, chapter, body, byName] = result.blocks
    expect(result.blocks).toHaveLength(6)
    expect(title).toMatchObject({ seq: 0, styleName: 'Title', align: 'center', outlineLevel: null })
    expect(title?.relativeSize).toBeCloseTo(52 / 22, 2)
    expect(prologue).toMatchObject({ outlineLevel: 0, styleId: 'Heading1', styleName: 'heading 1' })
    expect(prologue?.runs[0]?.bold).toBe(true)
    expect(text(book!)).toBe('Libro I — Primer libro')
    expect(chapter).toMatchObject({ outlineLevel: 1, styleName: 'heading 2' })
    expect(chapter?.runs[0]?.bold).toBe(true) // heredado de Heading1
    expect(body).toMatchObject({ type: 'PARAGRAPH', outlineLevel: null, relativeSize: 1 })
    expect(byName?.outlineLevel).toBe(2)
    expect(result.blocks.map((b) => b.seq)).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('keeps marks, merges equal runs and resolves character styles and direct formatting', async () => {
    const result = await extract(
      docx(
        p(
          r('Hola ') +
            r('mun') +
            r('do', '') +
            r(' fuerte', '<w:rStyle w:val="Strong"/>') +
            r(' no', '<w:rStyle w:val="Strong"/><w:b w:val="0"/>') +
            r(' it', '<w:i/><w:u w:val="single"/><w:strike/>') +
            r(' oculto', '<w:vanish/>'),
        ),
      ),
    )
    expect(result.blocks[0]?.runs).toEqual([
      { text: 'Hola mundo', bold: false, italic: false, underline: false, strike: false },
      { text: ' fuerte', bold: true, italic: false, underline: false, strike: false },
      { text: ' no', bold: false, italic: false, underline: false, strike: false },
      { text: ' it', bold: false, italic: true, underline: true, strike: true },
    ])
  })

  it('maps alignment, quotes, tabs, line breaks and lists', async () => {
    const result = await extract(
      docx(
        p(r('centro'), undefined, '<w:jc w:val="center"/>') +
          p(r('justo'), undefined, '<w:jc w:val="both"/>') +
          p(r('derecha'), undefined, '<w:jc w:val="end"/>') +
          p(r('cita'), 'Quote') +
          p(r('sangria'), undefined, '<w:ind w:left="720" w:right="720"/>') +
          p('<w:r><w:t>a</w:t><w:tab/><w:t>b</w:t><w:br/><w:t>c</w:t></w:r>') +
          p(r('uno'), undefined, '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>') +
          p(r('sub'), undefined, '<w:numPr><w:ilvl w:val="1"/><w:numId w:val="1"/></w:numPr>') +
          p(r('punto'), undefined, '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr>') +
          p(r('Capítulo'), 'Heading2', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>'),
      ),
    )
    const b = result.blocks
    expect(b.map((x) => x.align)).toEqual([
      'center',
      'justify',
      'right',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ])
    expect(b[3]?.quote).toBe(true)
    expect(b[3]?.runs[0]?.italic).toBe(true)
    expect(b[4]?.quote).toBe(true)
    expect(text(b[5]!)).toBe('a\tb\nc')
    expect(b[6]).toMatchObject({ type: 'LIST_ITEM', list: { ordered: true, level: 0, start: 1 } })
    expect(b[7]).toMatchObject({ type: 'LIST_ITEM', list: { ordered: true, level: 1, start: 3 } })
    expect(b[8]).toMatchObject({ type: 'LIST_ITEM', list: { ordered: false, level: 0, start: null } })
    expect(b[9]).toMatchObject({ type: 'PARAGRAPH', list: null, outlineLevel: 1 })
    expect(b[9]?.warnings).toContain('AUTO_NUMBERED_HEADING')
  })

  it('marks page breaks, sections and drops empty paragraphs', async () => {
    const result = await extract(
      docx(
        p(r('antes')) +
          p('<w:r><w:br w:type="page"/></w:r>') +
          p('') +
          p(r('después')) +
          p(r('mitad') + '<w:r><w:br w:type="page"/></w:r>' + r('otra')) +
          p(r('fin de sección'), undefined, '<w:sectPr/>') +
          p(r('nueva sección')) +
          p(r('salto'), undefined, '<w:pageBreakBefore/>'),
      ),
    )
    expect(result.blocks.map((b) => [text(b), b.pageBreakBefore])).toEqual([
      ['antes', false],
      ['después', true],
      ['mitad', false],
      ['otra', true],
      ['fin de sección', false],
      ['nueva sección', true],
      ['salto', true],
    ])
  })

  it('skips text boxes, deleted text, fallbacks and field codes, and keeps link text', async () => {
    const result = await extract(
      docx(
        p(
          r('visible') +
            '<w:del><w:r><w:delText>borrado</w:delText></w:r></w:del>' +
            '<w:ins><w:r><w:t> nuevo</w:t></w:r></w:ins>' +
            '<w:r><mc:AlternateContent><mc:Choice><w:drawing><wps:txbx><w:txbxContent>' +
            p(r('en cuadro')) +
            '</w:txbxContent></wps:txbx></w:drawing></mc:Choice><mc:Fallback><w:t>repetido</w:t></mc:Fallback>' +
            '</mc:AlternateContent></w:r>' +
            '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>PAGE</w:instrText></w:r>' +
            '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
            r(' 7') +
            '<w:r><w:fldChar w:fldCharType="end"/></w:r>' +
            '<w:hyperlink r:id="rIdX">' +
            r(' enlace') +
            '</w:hyperlink>',
        ),
      ),
    )
    expect(result.blocks).toHaveLength(1)
    expect(text(result.blocks[0]!)).toBe('visible nuevo 7 enlace')
    expect(result.blocks[0]?.warnings).toContain('LINK_REMOVED')
    expect(result.warnings).toMatchObject({ TRACKED_CHANGES: 2, TEXT_BOX_SKIPPED: 1 })
  })

  it('flattens tables with a warning', async () => {
    const result = await extract(
      docx(`<w:tbl><w:tr><w:tc>${p(r('celda 1'))}</w:tc><w:tc>${p(r('celda 2'))}</w:tc></w:tr></w:tbl>`),
    )
    expect(result.blocks.map(text)).toEqual(['celda 1', 'celda 2'])
    expect(result.blocks[0]?.warnings).toEqual(['TABLE_FLATTENED'])
    expect(result.blocks[1]?.warnings).toEqual([])
  })

  it('reads chapter anchors from bookmarks', async () => {
    const id = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
    const result = await extract(
      docx(
        p(`<w:bookmarkStart w:id="1" w:name="ca-${id}"/>` + r('Capítulo 1'), 'Heading2') +
          p(`<w:bookmarkStart w:id="2" w:name="ca_${id.replace(/-/g, '').toUpperCase()}"/>` + r('Capítulo 2'), 'Heading2') +
          p('<w:bookmarkStart w:id="3" w:name="_GoBack"/>' + r('otro')),
      ),
    )
    expect(result.blocks.map((b) => b.anchor)).toEqual([`ca-${id}`, `ca-${id}`, null])
  })

  it('splits paragraphs around images, hashes and deduplicates them', async () => {
    const result = await extract(
      docx(p(r('antes') + image('rId1', 'Un mapa') + r('después')) + p(image('rId2')) + p(image('rId3'))+ p(image('rId4')), {
        rels: [
          { id: 'rId1', target: 'media/image1.png' },
          { id: 'rId2', target: '/word/media/copia.png' },
          { id: 'rId3', target: 'http://example.com/x.png', external: true },
          { id: 'rId4', target: 'media/raro.emf' },
        ],
        media: { 'image1.png': PNG, 'copia.png': PNG, 'raro.emf': new Uint8Array(64).fill(1) },
      }),
    )
    const types = result.blocks.map((b) => b.type)
    expect(types).toEqual(['PARAGRAPH', 'IMAGE', 'PARAGRAPH', 'IMAGE'])
    expect(result.blocks[1]?.imageAlt).toBe('Un mapa')
    expect(result.blocks[1]?.imageSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(result.blocks[3]?.imageSha256).toBe(result.blocks[1]?.imageSha256)
    expect(result.images).toHaveLength(1)
    expect(result.images[0]?.contentType).toBe('image/png')
    expect(result.warnings).toMatchObject({ IMAGE_EXTERNAL: 1, IMAGE_UNSUPPORTED: 1 })
  })

  it('uses the converter for unsupported images', async () => {
    const data = docx(p(image('rId1')), {
      rels: [{ id: 'rId1', target: 'media/a.emf' }],
      media: { 'a.emf': new Uint8Array(64).fill(2) },
    })
    const result = await extractDocx(data, {
      limits: LIMITS,
      convertImage: () => Promise.resolve({ data: PNG, contentType: 'image/png' }),
    })
    expect(result.images).toHaveLength(1)
    expect(result.warnings.IMAGE_CONVERTED).toBe(1)
  })

  it('works without styles and numbering and survives style cycles', async () => {
    const result = await extract(docx(p(r('solo')) + p(r('ciclo'), 'Loop1'), { styles: null, numbering: null }))
    expect(result.blocks.map(text)).toEqual(['solo', 'ciclo'])
    const cyclic = await extract(docx(p(r('ciclo'), 'Loop1')))
    expect(cyclic.blocks[0]?.styleName).toBe('Loop 1')
  })

  it('rejects files that are not documents', async () => {
    expect(await failure(extract(strToU8('hola, no soy un zip')))).toBe('NOT_DOCX')
    expect(await failure(extract(zipSync({ 'a.txt': strToU8('x') })))).toBe('NOT_DOCX')
    expect(await failure(extract(docx('<w:p><w:r><w:t>roto</w:p>')))).toBe('NOT_DOCX')
    expect(await failure(extract(docx(p(''))))).toBe('EMPTY_DOCUMENT')
  })

  it('enforces resource limits', async () => {
    const many = docx(Array.from({ length: 20 }, (_, i) => p(r(`parrafo ${i}`))).join(''))
    expect(await failure(extract(many, { maxBlocks: 10 }))).toBe('TOO_MANY_BLOCKS')
    expect(await failure(extract(many, { maxTextLength: 50 }))).toBe('TOO_MUCH_TEXT')
    expect(await failure(extract(docx(p(r('x'.repeat(100)))), { maxBlockText: 10 }))).toBe('BLOCK_TOO_LONG')
    const runs = p(Array.from({ length: 6 }, (_, i) => r('a', i % 2 ? '<w:b/>' : '')).join(''))
    expect(await failure(extract(docx(runs), { maxRunsPerBlock: 3 }))).toBe('BLOCK_TOO_COMPLEX')
    const big = docx(p(r('x'.repeat(5000))))
    expect(
      await failure(
        extractDocx(big, {
          limits: LIMITS,
          archive: { maxFileBytes: 1e9, maxEntryBytes: 1000, maxUncompressedBytes: 1e9, maxEntries: 100 },
        }),
      ),
    ).toBe('ARCHIVE_TOO_LARGE')
    expect(
      await failure(
        extractDocx(big, {
          limits: LIMITS,
          archive: { maxFileBytes: 100, maxEntryBytes: 1e9, maxUncompressedBytes: 1e9, maxEntries: 100 },
        }),
      ),
    ).toBe('FILE_TOO_LARGE')
  })

  it('can be cancelled and reports progress', async () => {
    const controller = new AbortController()
    controller.abort()
    expect(await failure(extractDocx(docx(p(r('x'))), { limits: LIMITS, signal: controller.signal }))).toBe(
      'CANCELLED',
    )
    const phases: string[] = []
    await extractDocx(docx(p(r('x'))), { limits: LIMITS, onProgress: (e) => phases.push(e.phase) })
    expect(new Set(phases)).toEqual(new Set(['unzip', 'styles', 'document', 'images']))
  })
})
