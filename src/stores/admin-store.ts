import { defineStore } from 'pinia'
import { api } from 'boot/axios'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminProfile } from 'src/types/admin'

/**
 * Sesion del administrador. El token vive en una cookie HttpOnly del back que JavaScript nunca ve: el front solo sabe
 * si hay sesion preguntando a GET /api/admin/me. No se guarda nada en localStorage.
 */
export const useAdminStore = defineStore('admin', {
  state: () => ({
    profile: null as AdminProfile | null,
    // true cuando ya se pregunto al back en esta carga de pagina (haya o no sesion).
    checked: false,
  }),
  getters: {
    isLoggedIn: (state) => state.profile !== null,
  },
  actions: {
    /** Pregunta al back por la sesion. Un 401/403 significa "sin sesion"; un fallo de red se propaga. */
    async fetchProfile(): Promise<AdminProfile | null> {
      try {
        const { data } = await api.get<ApiEnvelope<AdminProfile>>('/api/admin/me')
        this.profile = data.data
      } catch (error) {
        const status = (error as { response?: { status?: number } }).response?.status
        if (status !== 401 && status !== 403) {
          this.checked = true
          throw error
        }
        this.profile = null
      }
      this.checked = true
      return this.profile
    },
    /** Solo una vez por carga de pagina; despues se usa lo que ya se sabe. */
    async ensureChecked() {
      if (!this.checked) {
        await this.fetchProfile()
      }
    },
    async logout() {
      try {
        await api.post('/api/admin/logout')
      } finally {
        this.clear()
      }
    },
    clear() {
      this.profile = null
      this.checked = true
    },
  },
})
