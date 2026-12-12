/** Espejo de DiscordStatusResponse del back. Nunca trae el token del webhook. */
export interface DiscordStatus {
  /** Hay aplicacion de Discord en el back (DISCORD_CLIENT_ID y DISCORD_CLIENT_SECRET): se puede conectar un canal. */
  configured: boolean
  connected: boolean
  guildId: string | null
  channelId: string | null
  channelUrl: string | null
  webhookName: string | null
  roleId: string | null
  connectedAt: string | null
  /** Por que fallo el ultimo envio (null si salio bien). */
  lastError: string | null
  lastErrorAt: string | null
}

/** Codigos fijos con los que el back vuelve al panel tras conectar (`?error=`). */
export const DISCORD_CONNECT_ERRORS = ['state', 'cancelled', 'failed', 'not_configured'] as const
export type DiscordConnectError = (typeof DISCORD_CONNECT_ERRORS)[number]
