/** Espejo de AdminProfileResponse (back: api-rest/admin/dto). Mantener sincronizado a mano. */
export interface AdminProfile {
  id: string
  githubId: number
  githubLogin: string
  displayName: string
  avatarUrl: string | null
  lastLoginAt: string
}
