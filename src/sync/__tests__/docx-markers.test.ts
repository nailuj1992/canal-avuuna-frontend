import { strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { extractDocx } from '../docx-extract'
import { addMarkers, markerName, scanParagraphs } from '../docx-markers'
import { ExtractError, type ManuscriptLimits } from '../manuscript'
import { docx, p, r } from './docx-fixture'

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

const ID_1 = '0f8fad5b-d9cb-469f-a165-70867728950e'
const ID_2 = '7c9e6679-7425-40de-944b-e07fc1f90ae7'
const ID_3 = '16fd2706-8baf-433b-82eb-8c7fada847da'

const bookmark = (name: string, id = 90) =>
  `<w:bookmarkStart w:id="${id}" w:name="${name}"/><w:bookmarkEnd w:id="${id}"/>`

/** Un cuadro de texto (no cuenta como parrafo), parrafos vacios, una tabla y titulos con y sin propiedades. */
function manuscript(extraHeading = '') {
  return docx(
    p(
      r('Portada') +
        '<w:r><mc:AlternateContent><mc:Choice><w:drawing><wps:txbx><w:txbxContent>' +
        p(r('Texto del cuadro')) +
        '</w:txbxContent></wps:txbx></w:drawing></mc:Choice><mc:Fallback>' +
        p(r('Alternativa')) +
        '</mc:Fallback></mc:AlternateContent></w:r>',
    ) +
      '<w:p/>' +
      p(r('Libro I — El despertar'), 'Heading1') +
      p(extraHeading + r('Capítulo 1 — La llegada'), 'Heading2') +
      p(r('Primer párrafo del capítulo uno.')) +
      '<w:tbl><w:tr><w:tc>' +
      p(r('Celda')) +
      '</w:tc></w:tr></w:tbl>' +
      p(r('Capítulo 2 — El viaje')) +
      p(r('Texto del capítulo dos.')) +
      p(r('Capítulo 3 — El regreso'), undefined, '<w:jc w:val="center"/>') +
      p(r('Texto del capítulo tres.')),
  )
}

async function extract(data: Uint8Array) {
  return extractDocx(data, { limits: LIMITS })
}

function seqOf(blocks: { runs: { text: string }[] }[], startsWith: string) {
  return blocks.findIndex((b) => b.runs.map((x) => x.text).join('').startsWith(startsWith))
}

describe('docx markers', () => {
  it('puts each marker in its heading so the extractor reads it back', async () => {
    const data = manuscript()
    const first = await extract(data)
    const targets = [
      { seq: seqOf(first.blocks, 'Capítulo 1'), chapterId: ID_1, title: 'La llegada' },
      { seq: seqOf(first.blocks, 'Capítulo 2'), chapterId: ID_2, title: 'El viaje' },
      { seq: seqOf(first.blocks, 'Capítulo 3'), chapterId: ID_3, title: 'El regreso' },
    ]

    const result = addMarkers(data, first.blocks, first.paragraphs ?? [], targets)

    expect(result).toMatchObject({ added: 3, kept: 0, skipped: [] })
    const again = await extract(result.data)
    // El texto no cambia: solo se agregan los marcadores.
    expect(again.blocks.map((b) => b.runs)).toEqual(first.blocks.map((b) => b.runs))
    expect(again.blocks[targets[0]!.seq]?.anchor).toBe(`ca-${ID_1}`)
    expect(again.blocks[targets[1]!.seq]?.anchor).toBe(`ca-${ID_2}`)
    expect(again.blocks[targets[2]!.seq]?.anchor).toBe(`ca-${ID_3}`)
    expect(again.blocks.filter((b) => b.anchor)).toHaveLength(3)

    // El marcador va despues de las propiedades del parrafo (Word exige que vayan primero) y con un nombre valido.
    const xml = new TextDecoder().decode(unzipSync(result.data)['word/document.xml'])
    expect(xml).toContain(`<w:pStyle w:val="Heading2"/></w:pPr><w:bookmarkStart w:id="0" w:name="${markerName(ID_1)}"/>`)
    expect(markerName(ID_1)).toMatch(/^[A-Za-z][A-Za-z0-9_]{0,39}$/)
    // El resto del archivo se copia igual.
    expect(unzipSync(result.data)['word/styles.xml']).toEqual(unzipSync(data)['word/styles.xml'])
  })

  it('keeps existing markers, never adds a second one and checks the heading text', async () => {
    const data = manuscript(bookmark(`ca-${ID_1}`, 7))
    const first = await extract(data)
    const one = seqOf(first.blocks, 'Capítulo 1')
    const two = seqOf(first.blocks, 'Capítulo 2')

    const result = addMarkers(data, first.blocks, first.paragraphs ?? [], [
      { seq: one, chapterId: ID_1, title: 'La llegada' },
      { seq: one, chapterId: ID_2, title: 'La llegada' },
      { seq: two, chapterId: ID_3, title: 'Otro título' },
      { seq: two, chapterId: ID_1, title: 'El viaje' },
      { seq: 999, chapterId: ID_2, title: 'Nada' },
    ])

    expect(result.added).toBe(0)
    expect(result.kept).toBe(1)
    expect(result.skipped.map((s) => s.reason)).toEqual([
      'OTHER_MARKER',
      'TEXT_MISMATCH',
      'MARKER_ELSEWHERE',
      'NOT_FOUND',
    ])
    expect(result.data).toBe(data)
  })

  it('numbers new bookmarks after the existing ones', async () => {
    const data = manuscript(bookmark('_Toc123', 41))
    const first = await extract(data)
    const result = addMarkers(data, first.blocks, first.paragraphs ?? [], [
      { seq: seqOf(first.blocks, 'Capítulo 2'), chapterId: ID_2, title: 'El viaje' },
    ])
    const xml = new TextDecoder().decode(unzipSync(result.data)['word/document.xml'])
    expect(xml).toContain(`<w:bookmarkStart w:id="42" w:name="${markerName(ID_2)}"/><w:bookmarkEnd w:id="42"/>`)
  })

  it('counts paragraphs like the extractor', () => {
    const scan = scanParagraphs(
      '<w:body><w:p><w:pPr/><w:r><w:t>a &gt; b</w:t></w:r></w:p><w:p/>' +
        '<w:del><w:p><w:r><w:t>borrado</w:t></w:r></w:p></w:del>' +
        '<w:p><w:r><m:oMath><w:p/></m:oMath></w:r></w:p></w:body>',
    )
    expect(scan.paragraphs).toHaveLength(3)
    expect(scan.paragraphs[1]?.insertAt).toBe(-1)
  })

  it('refuses archives that lie about their size', () => {
    const data = zipSync({ 'word/document.xml': strToU8('<w:document/>'), big: new Uint8Array(2048) })
    expect(() =>
      addMarkers(data, [], [], [], {
        maxFileBytes: 1e6,
        maxEntries: 10,
        maxEntryBytes: 1024,
        maxUncompressedBytes: 1e6,
      }),
    ).toThrow(ExtractError)
  })
})
