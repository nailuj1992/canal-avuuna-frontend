import type { ReportLine, SyncReport, SyncSessionInfo } from 'src/types/sync'

/**
 * Informe de una sincronizacion como CSV (separador ";" y BOM: Excel en español lo abre bien). Primero un resumen
 * (clave; valor) y despues una fila por elemento. Los textos que empiezan por =, +, -, @ se escapan para que una hoja
 * de calculo nunca los ejecute como formula.
 */
export interface CsvLabels {
  summary: Record<string, string>
  columns: [kind: string, title: string, action: string, moved: string, id: string]
  kind: (kind: ReportLine['kind']) => string
  action: (action: string) => string
  yes: string
}

const SEPARATOR = ';'

export function csvCell(value: string | number | boolean | null | undefined): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const row = (cells: (string | number | boolean | null | undefined)[]) => cells.map(csvCell).join(SEPARATOR)

export function reportCsv(report: SyncReport, session: SyncSessionInfo, labels: CsvLabels): string {
  const summary: [string, string | number][] = [
    ['file', session.fileName],
    ['format', session.format],
    ['sha256', session.fileSha256 ?? ''],
    ['appliedAt', report.appliedAt],
    ['chaptersCreated', report.chaptersCreated],
    ['chaptersUpdated', report.chaptersUpdated],
    ['chaptersMoved', report.chaptersMoved ?? 0],
    ['booksCreated', report.booksCreated],
    ['booksRenamed', report.booksRenamed],
    ['booksMoved', report.booksMoved ?? 0],
    ['unchanged', report.unchanged],
    ['excluded', report.excluded],
    ['absent', report.absent],
    ['imagesUploaded', report.imagesUploaded],
  ]
  const lines = summary.map(([key, value]) => row([labels.summary[key] ?? key, value]))
  lines.push('', row(labels.columns))
  for (const line of report.lines) {
    lines.push(
      row([
        labels.kind(line.kind),
        line.title,
        labels.action(line.action),
        line.moved ? labels.yes : '',
        line.targetId,
      ]),
    )
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

/** Nombre del archivo del informe: el del documento, sin extension, con la fecha. */
export function reportFileName(session: SyncSessionInfo, report: SyncReport, extension = 'csv'): string {
  const base = session.fileName.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} _-]+/gu, '_').trim() || 'informe'
  return `${base} - sincronizacion ${report.appliedAt.slice(0, 10)}.${extension}`
}

/** Descarga un archivo generado en el navegador. */
export function download(data: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
