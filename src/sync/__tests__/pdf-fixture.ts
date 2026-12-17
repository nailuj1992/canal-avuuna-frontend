/**
 * PDF sinteticos para las pruebas: paginas Carta con lineas de texto en Helvetica (normal o negrita) en posiciones
 * exactas, y un indice (marcadores) opcional. Texto en WinAnsi (sirve para el español).
 */

export interface FixtureLine {
  text: string
  y: number
  x?: number
  size?: number
  bold?: boolean
}

export interface FixtureOutline {
  title: string
  /** Pagina, desde 1. */
  page: number
  y: number
  children?: FixtureOutline[]
}

const WIN_ANSI: Record<string, number> = { '—': 0x97, '–': 0x96, '“': 0x93, '”': 0x94, '‘': 0x91, '’': 0x92, '…': 0x85, '•': 0x95 }

function pdfString(text: string): string {
  let out = '('
  for (const ch of text) {
    const code = WIN_ANSI[ch] ?? ch.charCodeAt(0)
    if (ch === '(' || ch === ')' || ch === '\\') out += '\\' + ch
    else if (code < 32 || code > 126) out += '\\' + code.toString(8).padStart(3, '0')
    else out += ch
  }
  return out + ')'
}

export function buildPdf(pages: FixtureLine[][], outline: FixtureOutline[] = []): Uint8Array {
  const objects: string[] = []
  const add = (body: string) => {
    objects.push(body)
    return objects.length
  }
  const catalog = add('')
  const pagesId = add('')
  const regular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
  const pageIds: number[] = []
  for (const lines of pages) {
    const stream = lines
      .map((l) => `BT /${l.bold ? 'F2' : 'F1'} ${l.size ?? 11} Tf ${l.x ?? 72} ${l.y} Td ${pdfString(l.text)} Tj ET`)
      .join('\n')
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
    pageIds.push(
      add(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Contents ${content} 0 R ` +
          `/Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R >> >> >>`,
      ),
    )
  }
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`

  let outlinesRef = ''
  if (outline.length > 0) {
    const root = add('')
    const build = (entries: FixtureOutline[], parent: number): number[] => {
      const ids = entries.map(() => add(''))
      entries.forEach((entry, i) => {
        const id = ids[i] as number
        const kids = build(entry.children ?? [], id)
        const page = pageIds[entry.page - 1] as number
        let dict = `<< /Title ${pdfString(entry.title)} /Parent ${parent} 0 R /Dest [${page} 0 R /XYZ 72 ${entry.y} 0]`
        if (i > 0) dict += ` /Prev ${ids[i - 1]} 0 R`
        if (i < ids.length - 1) dict += ` /Next ${ids[i + 1]} 0 R`
        if (kids.length > 0) dict += ` /First ${kids[0]} 0 R /Last ${kids[kids.length - 1]} 0 R /Count ${kids.length}`
        objects[id - 1] = dict + ' >>'
      })
      return ids
    }
    const top = build(outline, root)
    objects[root - 1] = `<< /Type /Outlines /First ${top[0]} 0 R /Last ${top[top.length - 1]} 0 R /Count ${top.length} >>`
    outlinesRef = ` /Outlines ${root} 0 R`
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R${outlinesRef} >>`

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((body, i) => {
    offsets.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  // Todo es ASCII (los acentos van como \ooo), asi que cada caracter es un byte.
  return new Uint8Array([...pdf].map((c) => c.charCodeAt(0)))
}
