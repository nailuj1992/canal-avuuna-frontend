# Canal Avuuna — frontend

Public site name: **Avuuna & Náiluj** (as on the YouTube channel; "Canal Avuuna" is only the project/repo name). Logo: `public/logo-96.webp` / `logo-320.webp`, favicons `favicon-32.png` and `apple-touch-icon.png`, generated from `img/Fondo Perfil.jpg`. The home page shows the official links directly (`components/links/LinksList.vue`), then Videos and Stories.

SPA en Quasar 2 (Vue 3 + TypeScript). Sitio público (inicio, enlaces, videos, clips de Twitch, relatos) y panel de administración con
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

## Despliegue en Vercel

Toda la configuración está en `vercel.json`; en el panel de Vercel solo hay que importar el repo y definir:

- **Project name:** `canal-avuuna` (la dirección queda `https://canal-avuuna.vercel.app`).
- **Production branch:** `dev` (Settings → Git; por defecto Vercel usa `main`, que no existe).
- **Variables de entorno:** `API_BASE_URL` y `SITE_URL`, las dos = URL pública del front
  (`https://canal-avuuna.vercel.app`): el front llama a su mismo dominio y Vercel reenvía al back (ver abajo).

`vercel.json` fija:

- Instalación y build con pnpm 11.1.1 (la misma versión que la CI) y salida en `dist/spa`.
- **Reenvío al back** de `/api/*`, `/oauth2/*`, `/login/oauth2/*`, `/share/*` y `/sitemap.xml` (Railway). Para el
  navegador todo es el mismo sitio: la cookie de sesión es de primera parte (`SameSite=Lax`, funciona también en
  Safari y con cookies de terceros bloqueadas) y no hace falta CORS. Si cambia la URL del back, cambiarla aquí.
- Reescritura de toda ruta a `index.html` (SPA en modo history): recargar `/relatos/...` no da 404. Los archivos que
  existen (assets, logos, `robots.txt`) se sirven antes que la reescritura.
- Cabeceras de seguridad que una `<meta>` CSP no puede llevar: `X-Frame-Options`, `frame-ancestors`, `nosniff`,
  `Referrer-Policy`, `Permissions-Policy`.
- Caché: un año para `/assets/*` (llevan hash en el nombre) y una semana para logos, iconos y `og-image.jpg` (sin
  hash: si cambian, renombrar el archivo).

**En el back (Railway):** `PUBLIC_URL` y `FRONTEND_URL` = URL del front, `SESSION_COOKIE_SAMESITE=Lax`. La callback de
la OAuth App de GitHub es `https://canal-avuuna.vercel.app/login/oauth2/code/github` (pasa por el reenvío).
