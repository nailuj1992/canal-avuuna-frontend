// Configuration for your app
// https://v2.quasar.dev/quasar-cli-vite/quasar-config-js

import { configure } from 'quasar/wrappers'
import dotenv from 'dotenv'

dotenv.config()

const API_BASE_URL = (process.env.API_BASE_URL || 'http://localhost:8080').replace(/\/$/, '')
// Direccion publica del front (https://...). Las etiquetas Open Graph necesitan URLs absolutas.
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '')

/**
 * robots.txt generado en la build: el sitemap lo sirve el back (conoce los relatos publicados), y Google acepta un
 * sitemap en otro dominio si robots.txt lo declara.
 */
const robotsTxt = {
  name: 'avuuna-robots',
  apply: 'build',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'robots.txt',
      source: `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${API_BASE_URL}/sitemap.xml\n`,
    })
  },
}

export default configure(function () {
  return {
    boot: ['i18n', 'theme', 'axios'],

    css: ['app.scss'],

    // Variables de index.html (ver la CSP): el origen del API al que se permite conectar.
    htmlVariables: {
      apiOrigin: API_BASE_URL,
      siteUrl: SITE_URL,
    },

    extras: ['roboto-font', 'material-icons'],

    build: {
      target: {
        browser: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari13.1'],
        node: 'node20',
      },

      vueRouterMode: 'history',

      env: {
        API_BASE_URL,
      },

      extendViteConf(viteConf) {
        viteConf.plugins = [...(viteConf.plugins || []), robotsTxt]
      },
    },

    devServer: {
      open: true,
      port: 9000,
    },

    framework: {
      config: {},
      plugins: ['Notify', 'Dialog', 'Loading', 'Dark'],
    },
  }
})
