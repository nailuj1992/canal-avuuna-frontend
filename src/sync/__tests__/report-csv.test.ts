import { describe, expect, it } from 'vitest'
import { csvCell, reportCsv, reportFileName } from '../report-csv'
import type { SyncReport, SyncSessionInfo } from 'src/types/sync'

const session = {
  id: 's1',
  fileName: 'Mi saga; versión final.docx',
  format: 'DOCX',
  fileSha256: 'a'.repeat(64),
} as SyncSessionInfo

const report: SyncReport = {
  storyId: 'st',
  storyCreated: false,
  booksCreated: 0,
  booksRenamed: 1,
  chaptersCreated: 1,
  chaptersUpdated: 2,
  unchanged: 3,
  excluded: 0,
  absent: 1,
  imagesUploaded: 0,
  appliedAt: '2026-12-17T10:00:00Z',
  chaptersMoved: 2,
  lines: [
    { itemKey: 'c1', kind: 'CHAPTER', action: 'CREATED', title: 'El "fin"; parte 1', targetId: 'id-1', detail: null },
    { itemKey: 'c2', kind: 'CHAPTER', action: 'UNCHANGED', title: '=HYPERLINK("x")', targetId: 'id-2', detail: null, moved: true },
  ],
}

const labels = {
  summary: { file: 'Archivo', chaptersMoved: 'Capítulos movidos' },
  columns: ['Tipo', 'Elemento', 'Acción', 'Movido', 'Id'] as [string, string, string, string, string],
  kind: (k: string) => (k === 'BOOK' ? 'Libro' : 'Capítulo'),
  action: (a: string) => ({ CREATED: 'Creado', UNCHANGED: 'Sin cambios' })[a] ?? a,
  yes: 'Sí',
}

describe('report csv', () => {
  it('escapes separators, quotes and formulas', () => {
    expect(csvCell('a;b')).toBe('"a;b"')
    expect(csvCell('di "hola"')).toBe('"di ""hola"""')
    expect(csvCell('=1+1')).toBe("'=1+1")
    expect(csvCell('-3')).toBe("'-3")
    expect(csvCell(null)).toBe('')
  })

  it('writes a summary and one row per item', () => {
    const csv = reportCsv(report, session, labels)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    const rows = csv.slice(1).split('\r\n')
    expect(rows[0]).toBe('Archivo;"Mi saga; versión final.docx"')
    expect(rows).toContain('Capítulos movidos;2')
    expect(rows).toContain('Tipo;Elemento;Acción;Movido;Id')
    expect(rows).toContain('Capítulo;"El ""fin""; parte 1";Creado;;id-1')
    expect(rows).toContain(`Capítulo;"'=HYPERLINK(""x"")";Sin cambios;Sí;id-2`)
  })

  it('names the file after the document and the date', () => {
    expect(reportFileName(session, report)).toBe('Mi saga_ versión final - sincronizacion 2026-12-17.csv')
  })
})
