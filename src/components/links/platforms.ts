import {
  fabBluesky,
  fabDiscord,
  fabFacebook,
  fabGithub,
  fabInstagram,
  fabTiktok,
  fabTwitch,
  fabXTwitter,
  fabYoutube,
} from '@quasar/extras/fontawesome-v6'
import type { Platform } from 'src/types/link'

// Kick no esta en Font Awesome: una K de bloques propia (formato de icono SVG de Quasar: "path|viewBox").
const kickIcon = 'M3 2h6v6h2V6h2V4h2V2h6v7h-2v2h-2v2h2v2h2v7h-6v-2h-2v-2h-2v-2H9v6H3z|0 0 24 24'

export interface PlatformInfo {
  /** Nombre por defecto del enlace al elegir la plataforma. */
  name: string
  icon: string
  /** Color de marca (fondo del icono). */
  color: string
  /** Ejemplo de URL para el campo del formulario. */
  example: string
}

export const PLATFORMS: Record<Platform, PlatformInfo> = {
  YOUTUBE: { name: 'YouTube', icon: fabYoutube, color: '#ff0033', example: 'https://www.youtube.com/@canal' },
  TWITCH: { name: 'Twitch', icon: fabTwitch, color: '#9146ff', example: 'https://www.twitch.tv/canal' },
  KICK: { name: 'Kick', icon: kickIcon, color: '#53fc18', example: 'https://kick.com/canal' },
  TIKTOK: { name: 'TikTok', icon: fabTiktok, color: '#111111', example: 'https://www.tiktok.com/@canal' },
  X: { name: 'X', icon: fabXTwitter, color: '#111111', example: 'https://x.com/canal' },
  BLUESKY: { name: 'Bluesky', icon: fabBluesky, color: '#1185fe', example: 'https://bsky.app/profile/canal' },
  FACEBOOK: { name: 'Facebook', icon: fabFacebook, color: '#1877f2', example: 'https://www.facebook.com/canal' },
  INSTAGRAM: { name: 'Instagram', icon: fabInstagram, color: '#e1306c', example: 'https://www.instagram.com/canal' },
  DISCORD: { name: 'Discord', icon: fabDiscord, color: '#5865f2', example: 'https://discord.gg/invitacion' },
  GITHUB: { name: 'GitHub', icon: fabGithub, color: '#24292f', example: 'https://github.com/usuario' },
  WEBSITE: { name: 'Web', icon: 'language', color: '#6b3fa0', example: 'https://ejemplo.com' },
  OTHER: { name: '', icon: 'link', color: '#6b3fa0', example: 'https://ejemplo.com' },
}

export const PLATFORM_ORDER = Object.keys(PLATFORMS) as Platform[]

/** Color del texto/icono sobre el color de marca (Kick es verde claro: necesita texto oscuro). */
export const iconTextColor = (platform: Platform) => (platform === 'KICK' ? '#0b0b0b' : '#ffffff')

/** Igual que la validacion del back: solo https con host. Evita guardar algo que el back rechazaria. */
export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && url.hostname !== '' && url.username === '' && url.password === ''
  } catch {
    return false
  }
}
