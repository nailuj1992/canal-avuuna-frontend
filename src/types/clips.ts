/** Espejo de los DTO de clips de Twitch (api-rest/clip/dto). Mantener sincronizado a mano. */
export type ClipOrder = 'popular' | 'recent'

export interface Clip {
  id: string
  title: string
  creatorName: string | null
  viewCount: number
  durationSeconds: number
  createdAt: string
  thumbnailUrl: string | null
  /** Enlace al clip en Twitch. */
  url: string
  /** Solo significativo en el panel: el sitio publico nunca recibe ocultos. */
  hidden: boolean
}

export interface TwitchChannelInfo {
  login: string
  displayName: string | null
  url: string
  connectedAt: string
}

export interface ClipsInfo {
  channel: TwitchChannelInfo | null
  clipCount: number
  lastSyncedAt: string | null
}

export interface ClipsStatus {
  configured: boolean
  channel: TwitchChannelInfo | null
  lastRunAt: string | null
  lastSuccessAt: string | null
  /** Por que fallo la ultima sincronizacion; null si salio bien. */
  lastError: string | null
  clipCount: number
  hiddenCount: number
}

/** Ids (slugs) de clip de Twitch. Se valida antes de construir la URL del reproductor. */
export const isClipId = (id: string) => /^[A-Za-z0-9_-]{1,100}$/.test(id)

/**
 * Reproductor de clips de Twitch. Twitch exige `parent` = el dominio donde se inserta: se toma de la pagina, asi
 * funciona igual en local y en produccion sin configurar nada.
 */
export function clipEmbedUrl(id: string, host: string = window.location.hostname): string | null {
  if (!isClipId(id)) return null
  const params = new URLSearchParams({ clip: id, parent: host, autoplay: 'true' })
  return `https://clips.twitch.tv/embed?${params.toString()}`
}
