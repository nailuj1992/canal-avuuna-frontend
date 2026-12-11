import { currentLocale } from 'src/i18n'

/** 3723 -> "1:02:03"; 253 -> "4:13". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

export function formatDate(iso: string, style: 'medium' | 'long' = 'medium'): string {
  return new Intl.DateTimeFormat(currentLocale(), { dateStyle: style }).format(new Date(iso))
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat(currentLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** 15300 -> "15 K" (es) / "15K" (en). */
export function formatCount(value: number): string {
  return new Intl.NumberFormat(currentLocale(), { notation: 'compact' }).format(value)
}

/** Ids de YouTube: 11 caracteres [A-Za-z0-9_-]. Se valida antes de construir URLs de inserción. */
export const isVideoId = (id: string) => /^[A-Za-z0-9_-]{11}$/.test(id)
