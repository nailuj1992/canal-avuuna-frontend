/** Espejo de los DTO de enlaces del back (api-rest/link/dto). Mantener sincronizado a mano. */
export type Platform =
  | 'YOUTUBE'
  | 'TWITCH'
  | 'KICK'
  | 'TIKTOK'
  | 'X'
  | 'BLUESKY'
  | 'FACEBOOK'
  | 'INSTAGRAM'
  | 'DISCORD'
  | 'GITHUB'
  | 'WEBSITE'
  | 'OTHER'

/** PublicLinkResponse */
export interface PublicLink {
  id: string
  platform: Platform
  label: string
  url: string
  description: string | null
}

/** LinkResponse (panel) */
export interface AdminLink extends PublicLink {
  visible: boolean
  position: number
  updatedAt: string
}

/** LinkRequest */
export interface LinkInput {
  platform: Platform
  label: string
  url: string
  description: string | null
  visible: boolean
}
