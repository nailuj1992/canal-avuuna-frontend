import { route } from 'quasar/wrappers'
import { createMemoryHistory, createRouter, createWebHashHistory, createWebHistory } from 'vue-router'
import routes from './routes'
import { useAdminStore } from 'stores/admin-store'
import { isSupportedLocale } from 'src/i18n'
import { chooseLocale } from 'src/i18n/locale'

declare module 'vue-router' {
  interface RouteMeta {
    /** Exige sesion de administrador; sin ella lleva a /admin/login. */
    requiresAdmin?: boolean
    /** Solo sin sesion (la pagina de login); con sesion lleva al panel. */
    guestOnly?: boolean
    /** Clave i18n del titulo de la pagina (pestaña del navegador). */
    titleKey?: string
    /** Icono de la seccion (paginas "proximamente"). */
    icon?: string
  }
}

export default route(function () {
  const createHistory = process.env.SERVER
    ? createMemoryHistory
    : process.env.VUE_ROUTER_MODE === 'history'
      ? createWebHistory
      : createWebHashHistory

  const Router = createRouter({
    scrollBehavior: (_to, _from, saved) => saved ?? { left: 0, top: 0 },
    routes,
    history: createHistory(process.env.MODE === 'ssr' ? void 0 : process.env.VUE_ROUTER_BASE),
  })

  Router.beforeEach(async (to) => {
    // ?lang=en (enlaces compartidos y buscadores): pone el selector de idioma y se quita de la URL. El idioma del
    // contenido lo decide solo ese selector.
    const lang = to.query.lang
    if (lang !== undefined) {
      if (isSupportedLocale(lang)) await chooseLocale(lang)
      const query = { ...to.query }
      delete query.lang
      return { path: to.path, query, hash: to.hash, replace: true }
    }

    const needsSession = to.matched.some((r) => r.meta.requiresAdmin || r.meta.guestOnly)
    // Las paginas publicas no consultan la sesion: el visitante comun nunca llama al panel.
    if (!needsSession) return true

    const admin = useAdminStore()
    try {
      await admin.ensureChecked()
    } catch {
      // Back caido: sin poder confirmar la sesion, el panel no se muestra; el login si (muestra el boton).
      return to.matched.some((r) => r.meta.requiresAdmin) ? { name: 'admin-login' } : true
    }
    if (to.matched.some((r) => r.meta.requiresAdmin) && !admin.isLoggedIn) {
      return { name: 'admin-login' }
    }
    if (to.matched.some((r) => r.meta.guestOnly) && admin.isLoggedIn) {
      return { name: 'admin-home' }
    }
    return true
  })

  return Router
})
