/** Espejo de los DTO del catalogo de YouTube (api-rest/youtube/dto). Mantener sincronizado a mano. */
export type VideoKind = 'VIDEO' | 'SHORT'

export interface Video {
  id: string
  title: string
  publishedAt: string
  durationSeconds: number
  thumbnailUrl: string | null
  viewCount: number | null
  kind: VideoKind
}

export interface Page<T> {
  items: T[]
  page: number
  size: number
  total: number
  hasMore: boolean
}

export interface PlaylistInfo {
  id: string
  title: string
  description: string | null
  thumbnailUrl: string | null
  publishedAt: string
  videoCount: number
}

export interface PlaylistDetail {
  playlist: PlaylistInfo
  videos: Video[]
}

export interface CatalogInfo {
  channelUrl: string | null
  videoCount: number
  shortCount: number
  playlistCount: number
  lastSyncedAt: string | null
}

export type SyncStatus = 'RUNNING' | 'SUCCESS' | 'FAILED'

export interface SyncRun {
  id: string
  trigger: 'SCHEDULED' | 'MANUAL'
  status: SyncStatus
  startedAt: string
  finishedAt: string | null
  videoCount: number
  shortCount: number
  playlistCount: number
  error: string | null
}

export interface YoutubeStatus {
  configured: boolean
  running: boolean
  channelUrl: string | null
  latestRun: SyncRun | null
  lastSuccess: SyncRun | null
  videoCount: number
  shortCount: number
  playlistCount: number
}
