/** Canal de Discord de cada tipo de anuncio (DiscordPurpose del back). */
export const DISCORD_PURPOSES = ['CHAPTERS', 'YOUTUBE', 'LIVE'] as const
export type DiscordPurpose = (typeof DISCORD_PURPOSES)[number]

/** Tipos de anuncio (MessageKind del back), con el canal al que van. */
export const MESSAGE_KINDS = ['CHAPTER', 'CHAPTER_BATCH', 'VIDEO', 'SHORT', 'PREMIERE', 'LIVE'] as const
export type MessageKind = (typeof MESSAGE_KINDS)[number]

export type Mention = 'NONE' | 'ROLE' | 'EVERYONE' | 'HERE'

/** Espejo de DiscordStatusResponse.Channel. Nunca trae el token del webhook. */
export interface DiscordChannel {
  purpose: DiscordPurpose
  guildId: string
  channelId: string
  channelUrl: string
  webhookName: string | null
  connectedAt: string
  /** Por que fallo el ultimo envio (null si salio bien). */
  lastError: string | null
  lastErrorAt: string | null
}

export interface DiscordStatus {
  /** Hay aplicacion de Discord en el back (DISCORD_CLIENT_ID y DISCORD_CLIENT_SECRET): se pueden conectar canales. */
  configured: boolean
  channels: DiscordChannel[]
}

/** Espejo de MessageTemplateResponse. */
export interface MessageTemplate {
  kind: MessageKind
  purpose: DiscordPurpose
  text: string
  defaultText: string
  usesDefaultText: boolean
  mention: Mention
  roleId: string | null
  /** Variables admitidas, sin llaves. */
  variables: string[]
  /** Datos de ejemplo para la vista previa (los mismos del mensaje de prueba). */
  sample: Record<string, string>
  /** El texto debe llevar {enlace}: todos menos los directos, que van con tarjeta y boton. */
  linkRequired: boolean
}

/** Espejo de TwitchStatusResponse. Nunca trae el secreto de la suscripcion. */
export interface TwitchStatus {
  /** Hay aplicacion de Twitch en el back (TWITCH_CLIENT_ID y TWITCH_CLIENT_SECRET). */
  configured: boolean
  connected: boolean
  login: string | null
  displayName: string | null
  channelUrl: string | null
  /** "enabled", "webhook_callback_verification_pending" u otro (fallo: el back la recrea cada hora). */
  status: string | null
  active: boolean
  lastAnnouncedAt: string | null
  connectedAt: string | null
  checkedAt: string | null
  /** Segundos que se espera tras empezar un directo antes de anunciarlo (0 a 600; por defecto 60). */
  announceDelaySeconds: number
}

/** Esperas que se ofrecen en el panel antes de anunciar un directo, en segundos. */
export const TWITCH_ANNOUNCE_DELAYS = [0, 30, 60, 90, 120, 180, 300, 600]

export const TWITCH_ENABLED = 'enabled'
export const TWITCH_PENDING = 'webhook_callback_verification_pending'

/** Codigos fijos con los que el back vuelve al panel tras conectar (`?error=`). */
export const DISCORD_CONNECT_ERRORS = ['state', 'cancelled', 'failed', 'not_configured'] as const
export type DiscordConnectError = (typeof DISCORD_CONNECT_ERRORS)[number]

export const MESSAGE_TEXT_MAX = 1800
const DISCORD_MAX = 2000
const VARIABLE = /\{([A-Za-z_]+)\}/g

/** Variables de la plantilla que ese tipo no admite (el back la rechazaria). */
export function unknownVariables(text: string, allowed: string[]): string[] {
  return [...text.matchAll(VARIABLE)].map((m) => m[1] ?? '').filter((v) => !allowed.includes(v))
}

/**
 * Vista previa del mensaje, como lo arma el back (MessageTemplate.render): reemplaza las variables, omite una linea
 * cuya variable esta vacia si no le queda texto y antepone la mencion. Una variable de lista ({capitulos}, un elemento
 * por linea) repite su linea por cada elemento. Los valores no se escapan aqui: se muestran tal cual se veran.
 */
export function renderPreview(text: string, values: Record<string, string>, mention: Mention,
  roleId: string | null): string {
  const lines: string[] = []
  for (const line of text.replace(/\r\n/g, '\n').trim().split('\n')) {
    for (const each of expandList(line, values)) {
      const rendered = renderLine(line, each)
      if (rendered !== null) lines.push(rendered)
    }
  }
  return (mentionPrefix(mention, roleId) + lines.join('\n').trim()).slice(0, DISCORD_MAX)
}

/** Los valores con que se pinta la linea: una vez, o una por elemento si usa una variable de lista. */
function expandList(line: string, values: Record<string, string>): Record<string, string>[] {
  const list = [...line.matchAll(VARIABLE)].map((m) => m[1] ?? '').find((name) => values[name]?.includes('\n'))
  if (list === undefined) return [values]
  const items = (values[list] ?? '').split('\n').map((item) => item.trim()).filter((item) => item !== '')
  return items.map((item) => ({ ...values, [list]: item }))
}

function renderLine(line: string, values: Record<string, string>): string | null {
  let hadEmpty = false
  const rendered = line.replace(VARIABLE, (_, name: string) => {
    const value = (values[name] ?? '').trim()
    if (value === '') hadEmpty = true
    return value
  })
  const rest = line.replace(VARIABLE, '')
  return hadEmpty && !/[\p{L}\p{N}]/u.test(rest) ? null : rendered
}

function mentionPrefix(mention: Mention, roleId: string | null): string {
  switch (mention) {
    case 'ROLE': return `@${roleId ?? 'rol'} `
    case 'EVERYONE': return '@everyone '
    case 'HERE': return '@here '
    default: return ''
  }
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Formato basico de Discord para la vista previa: encabezados (#, ##, ###), **negrita**, *cursiva*, ~~tachado~~,
 * ||spoiler|| y la mencion
 * inicial. Todo el texto se escapa antes, asi que el resultado es seguro para v-html.
 */
export function previewToHtml(text: string): string {
  return text.split('\n').map((line, index) => {
    let html = escapeHtml(line)
    if (index === 0) html = html.replace(/^(@\S+) /, '<span class="md-mention">$1</span> ')
    html = html.replace(/~~(.+?)~~/g, '<s>$1</s>').replace(/\|\|(.+?)\|\|/g, '<span class="md-spoiler">$1</span>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>')
    const heading = /^#{1,3} (.*)$/.exec(html)
    return heading ? `<span class="md-h">${heading[1]}</span>` : html
  }).join('<br>')
}
