import { boot } from 'quasar/wrappers'
import { Notify } from 'quasar'
import axios from 'axios'
import type { Router } from 'vue-router'
import { i18n } from 'src/i18n'
import { useAdminStore } from 'stores/admin-store'

export const API_BASE_URL = process.env.API_BASE_URL as string

/** URL que inicia el login con GitHub (la maneja Spring Security en el back). */
export const GITHUB_LOGIN_URL = `${API_BASE_URL}/oauth2/authorization/github`

// withCredentials: la sesion del admin va en una cookie HttpOnly del back, que el navegador solo envia a otro origen
// si se le pide. No quitar.
const api = axios.create({ baseURL: API_BASE_URL, withCredentials: true })

api.interceptors.request.use((config) => {
  // El back responde (mensajes de exito/error) en el idioma de la interfaz.
  config.headers.set('Accept-Language', i18n.global.locale.value)
  return config
})

let appRouter: Router | null = null

/**
 * Sesion terminada mientras se usaba el panel (token vencido, o la cuenta salio de la lista de permitidos): limpia el
 * estado y vuelve al login. Varias peticiones pueden fallar a la vez; solo la primera avisa.
 */
function endSession() {
  const admin = useAdminStore()
  if (!admin.isLoggedIn) return
  admin.clear()
  Notify.create({ type: 'warning', message: i18n.global.t('errors.sessionExpired') })
  if (appRouter && appRouter.currentRoute.value.path.startsWith('/admin')) {
    void appRouter.push('/admin/login')
  }
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const code = error.response?.data?.code
    const url: string = error.config?.url ?? ''
    // 401 = sin sesion o token vencido; 403 ADM-0403 = la cuenta ya no esta en la lista de permitidos. Otros 403
    // (p. ej. ADM-0405, origen no permitido) son errores de la peticion, no de la sesion.
    const sessionLost = status === 401 || (status === 403 && code === 'ADM-0403')
    // /api/admin/me es la propia comprobacion de sesion: su 401 no es "la sesion se acaba de perder".
    if (sessionLost && url.startsWith('/api/admin/') && url !== '/api/admin/me') {
      endSession()
    }
    return Promise.reject(error)
  },
)

export default boot(({ router }) => {
  appRouter = router
})

export { api }
