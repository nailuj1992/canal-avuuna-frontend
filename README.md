# Canal Avuuna — frontend

Public site name: **Avuuna & Náiluj** (as on the YouTube channel; "Canal Avuuna" is only the project/repo name). Logo: `public/logo-96.webp` / `logo-320.webp`, favicons `favicon-32.png` and `apple-touch-icon.png`, generated from `img/Fondo Perfil.jpg`. The home page shows the official links directly (`components/links/LinksList.vue`), then Videos and Stories.

SPA en Quasar 2 (Vue 3 + TypeScript). Sitio público (inicio, enlaces, videos, relatos) y panel de administración con
login de GitHub.

## Desarrollo local

Requisitos: Node 22 y pnpm 11. El back debe estar corriendo en `http://localhost:8080`.

```powershell
copy .env.example .env
pnpm install
pnpm dev
```

Abre `http://localhost:9000`. El panel está en `/admin`.

| Comando | Qué hace |
|---|---|
| `pnpm dev` | servidor de desarrollo (puerto 9000) |
| `pnpm run lint` | ESLint |
| `pnpm run typecheck` | vue-tsc |
| `pnpm run build` | build de producción en `dist/spa` |

## Despliegue en Cloudflare Pages

- **Build command:** `pnpm run build`
- **Build output directory:** `dist/spa`
- **Variables de entorno:** `API_BASE_URL` = URL pública del back (sin barra final), `NODE_VERSION=22`.
- `public/_redirects` hace que todas las rutas sirvan `index.html`; `public/_headers` añade cabeceras de seguridad.

En el back (Railway) hay que poner la URL de Pages en `FRONTEND_URL` y en `CORS_ALLOWED_ORIGINS`.

**Cookie de sesión:** `*.pages.dev` y `*.up.railway.app` son sitios distintos, así que el navegador puede bloquear la
cookie del panel. Lo recomendado es un dominio propio (p. ej. `canalavuuna.com` y `api.canalavuuna.com`).
