# AGENTS.md — Canal Avuuna frontend

Public site name: **Avuuna & Náiluj** (as on the YouTube channel; "Canal Avuuna" is only the project/repo name). Logo: `public/logo-96.webp` / `logo-320.webp`, favicons `favicon-32.png` and `apple-touch-icon.png`, generated from `img/Fondo Perfil.jpg`. The home page shows the official links directly (`components/links/LinksList.vue`), then Videos and Stories.

Quasar 2 SPA (Vue 3 `<script setup lang="ts">`, `@quasar/app-vite`), Pinia, vue-i18n v11, axios.
Deployed as static files on **Vercel** (`vercel.json`); the API is the Spring Boot backend on Railway.

## Rules

- **pnpm only** (v11), Node 22. Before finishing a change: `pnpm run lint`, `pnpm run typecheck`, `pnpm test`, `pnpm run build`.
- Every page lives under a layout with a `<q-layout>` (PublicLayout, AdminLayout, BlankLayout).
- All UI text goes through i18n (`src/i18n/{es,en}/*.json`, aggregated by `index.ts`). **Spanish is the default**;
  every key must exist in both catalogs.
- Never commit `.env`. Single branch `dev` (default, deploys to Vercel), protected: changes only via pull request from feature/, fix/, chore/, docs/ or refactor/ branches. Commit only when asked.

## Layout

```
src/
  boot/axios.ts        — `api` instance (withCredentials, Accept-Language), GITHUB_LOGIN_URL, session-lost handling
  boot/i18n.ts, theme.ts
  i18n/                — index.ts (createI18n, default es), locale.ts (applyLocale / chooseLocale)
  router/              — routes.ts (table) + index.ts (guard, RouteMeta typing)
  stores/admin-store.ts — admin session (profile from GET /api/admin/me)
  layouts/             — PublicLayout (site), AdminLayout (panel), BlankLayout (login, 404); all three include
                         ScrollTopButton (floating "back to top", inside q-page-container)
  pages/public/, pages/admin/
  types/               — hand-written mirrors of backend DTOs (keep in sync manually)
vercel.json — Vercel build (pnpm 11), proxy of backend routes to Railway, SPA rewrite, security and cache headers
```

## Admin session

- The backend sets an **HttpOnly cookie** (`ca_session`) after GitHub OAuth. JavaScript never sees a token: nothing is
  stored in localStorage, no `Authorization` header is sent. `withCredentials: true` on `api` is mandatory.
- Login = full-page navigation to `${API_BASE_URL}/oauth2/authorization/github`. The backend redirects back to
  `/admin` (success) or `/admin/login?error=not_allowed|oauth_failed`. Only known error codes are shown.
- Router guard: routes with `meta.requiresAdmin` call `admin.ensureChecked()` (one `GET /api/admin/me` per page load);
  `guestOnly` (login) redirects to the panel when a session exists. **Public routes never call the admin API.**
- `boot/axios.ts`: a 401, or 403 `ADM-0403` (account removed from the allowlist), from any `/api/admin/*` call except
  `/me` ends the session locally and goes to `/admin/login`. Other 403s (e.g. `ADM-0405`, origin not allowed) are
  request errors, not session loss.
- Writes to `/api/admin/**` must come from an origin listed in the backend's `CORS_ALLOWED_ORIGINS`.

## Links (phase 3)

- Public `/enlaces` (`pages/public/LinksPage.vue`) reads `GET /api/public/links`; admin `/admin/enlaces`
  (`pages/admin/AdminLinksPage.vue` + `components/links/LinkFormDialog.vue`) uses `/api/admin/links`.
- `components/links/platforms.ts` maps each backend `Platform` to name, brand color and icon (Font Awesome 6 SVG
  from `@quasar/extras`, no font files; Kick has its own path). A new backend platform needs an entry here.
- URLs are https-only on both sides (`isHttpsUrl` mirrors the backend `LinkDraft` check). Public links open with
  `rel="noopener noreferrer me"`.
- After every admin write the list is re-fetched; one write at a time (`busy`), since reordering sends the full id list.

## Videos (phase 4)

- Public `/videos` (`pages/public/VideosPage.vue`): tabs Videos / Shorts / Playlists and the order live in the URL
  query (`?tab=shorts&order=oldest`). Paginated with "load more" (`GET /api/public/videos`); stale responses from a
  previous tab are dropped (`requestId`). `/videos/playlist/:playlistId` shows one playlist in YouTube order.
- Videos play in a dialog with the `youtube-nocookie.com` embed (`components/videos/VideoPlayerDialog.vue`); the id is
  validated (`isVideoId`) before building the URL. CSP: `frame-src https://www.youtube-nocookie.com`, thumbnails from
  `i.ytimg.com`.
- Admin `/admin/youtube`: status + "Sync now"; polls `/api/admin/youtube/status` every 3 s while a run is in progress.

## Twitch clips

- Public `/clips` (`pages/public/ClipsPage.vue`): its own page (separate from YouTube), most viewed first, `?order=recent`
  for newest. Paginated with "load more" (`GET /api/public/clips`, `GET /api/public/clips/info` for the header); the
  backend never sends hidden clips.
- Clips play in `components/clips/ClipPlayerDialog.vue` with the Twitch embed
  (`https://clips.twitch.tv/embed?clip=<id>&parent=<host>`). Twitch requires `parent` = the embedding domain:
  `clipEmbedUrl` (`types/clips.ts`) takes `window.location.hostname`, so it works locally and in production with no
  config. The id is validated (`isClipId`) first. CSP: `frame-src https://clips.twitch.tv`, thumbnails from
  `static-cdn.jtvnw.net` and `clips-media-assets2.twitch.tv` (the backend drops any other thumbnail host).
- Admin `/admin/clips`: channel (`PUT /api/admin/clips/channel/{login}`, `DELETE .../channel`; independent of the
  Discord live announcements), sync (`POST /api/admin/clips/sync`, 1 min cooldown) and a per-clip visible/hidden toggle
  (`PUT /api/admin/clips/{id}/hidden`).
- Video and clip cards, the grid and the player dialog share the styles in `src/css/media.scss` (classes
  `video-card`, `video-grid`, `player`), loaded globally so both pages get them.

## Stories (phase 5)

- Stories → books (prologue, books, epilogue) → chapters. Public: `/relatos` (stories), `/relatos/:storySlug` (its books
  and chapters), `/relatos/:storySlug/:bookSlug/:chapterSlug` (reading, prev/next within the story). Admin:
  `/admin/relatos` (stories), `/admin/relatos/:storyId` (books and chapters), `/admin/relatos/:storyId/libro/:bookId/nuevo`,
  `/admin/relatos/capitulo/:chapterId`. Only BOOK-kind books get move buttons; prologue/epilogue options are disabled
  in `BookFormDialog` when the story already has one.
- `components/stories/extensions.ts` is the single Tiptap schema for the editor (`ChapterEditor.vue`) and the reader
  (`ChapterContent.vue`, a read-only editor: no `v-html`). The back accepts only those nodes/marks
  (`TiptapDocument`): keep both in sync.
- The editor sends the loaded `version` on save (409 = edited elsewhere), warns on leaving with unsaved changes, saves
  with Ctrl+S, and saves before opening the publication dialog. Scheduling uses `<input type="datetime-local">` in the
  browser's time zone, sent as UTC ISO.
- Images: `story-image.ts` (node `image`; parses only its own `figure.story-image`, so pasted external images are
  dropped). Upload via `POST /api/admin/images`, then align left/right (float, text wraps), center or full and size
  S/M/L from the image bar. Under 600 px every image is full width. CSP `img-src` allows `https://*.supabase.co`.

## Discord (announcements: chapters, YouTube, Twitch lives)

- `/admin/discord` (`pages/admin/AdminDiscordPage.vue`) has two tabs. **Channels**: one `DiscordChannelCard` per
  purpose (`CHAPTERS`, `YOUTUBE`, `LIVE`). "Connect" is a full-page navigation to
  `${API_BASE_URL}/api/admin/discord/connect?purpose=<PURPOSE>`; the backend redirects to Discord (OAuth2
  `webhook.incoming`: the admin picks server and channel there) and back to `/admin/discord?connected=<PURPOSE>` or
  `?error=state|cancelled|failed|not_configured`. Only those values are shown, then the query is cleared. Test and
  disconnect use `POST /api/admin/discord/test/{kind}` and `DELETE /api/admin/discord/{purpose}`. The LIVE card holds
  `TwitchConnect` (`GET/PUT {login}/DELETE /api/admin/twitch`; status `enabled`, `webhook_callback_verification_pending`
  or a failure the backend retries hourly) and the wait before announcing a live (`announceDelaySeconds`, options in
  `TWITCH_ANNOUNCE_DELAYS`, saved on change with `PATCH /api/admin/twitch`; kept when the channel is disconnected).
- **Messages**: one `MessageTemplateEditor` per kind (`GET /api/admin/discord/messages`,
  `PUT /api/admin/discord/messages/{kind}`, `DELETE .../{kind}/text` restores the default text and keeps the mention).
  Text must contain `{enlace}` when the template's `linkRequired` is true (every kind but LIVE) and only the kind's
  variables (checked here and in the backend). `CHAPTER_BATCH` ("Varios capítulos a la vez") is used when several
  chapters of one book come out together; its `{capitulos}` is a list (one per line in `sample`): `renderPreview`
  repeats the line holding a multi-line value once per item, as the backend does. LIVE messages carry a backend-built card (avatar, title, category,
  viewers, stream capture, "Ver directo" button); the editor shows a static mock of it (`LiveCardPreview`). Mention: none, role
  (numeric id), `@everyone` or `@here`. The preview (`renderPreview` + `previewToHtml` in `types/discord.ts`) mirrors the
  backend render with the sample data; `previewToHtml` escapes everything before formatting, so it is safe for
  `v-html`. "Send test" needs the saved text and a connected channel; it shows the mention but notifies nobody.
- `MessageTagsReference` (top of the Messages tab) lists the tags each channel accepts (Stories, YouTube, Twitch),
  built from the templates' `variables`/`sample` (a per-channel label can override `discord.variables.*` via
  `discord.reference.vars.<PURPOSE>.<name>`), plus the mentions (`@everyone`, `@here`, role, none: chosen in the
  selector, never typed) and the Discord formatting the preview renders (bold, italic, headings, strike, spoiler).
- In vue-i18n messages a literal `@` must be written `{'@'}` and braces `{'{'}`/`{'}'}`.
- Status types (`types/discord.ts`) never carry the webhook token or the Twitch subscription secret. `lastError` shows
  why the last message to that channel failed (e.g. the webhook was deleted in Discord: connect again).

## Manuscript sync (`/admin/relatos/:storyId/sincronizar`, `/admin/relatos/sincronizar`, `…/sincronizar/historial`)

- `src/sync/docx-extract.ts` reads a `.docx` without the DOM (fflate streaming unzip with byte limits, saxes):
  styles (basedOn chains, docDefaults, character styles), outline levels, sizes relative to the body, alignment,
  quotes, lists, page/section breaks, bookmarks `ca-<uuid>` as anchors, images (hashed, deduplicated, unsupported or
  too large ones converted with OffscreenCanvas when possible). Skips text boxes, deleted text, field codes and hidden
  text with warnings. Limits: `ARCHIVE_LIMITS` + the server's `ManuscriptLimits` (`GET /api/admin/sync/limits`).
- `.pdf`: `extract.ts` loads pdf.js on demand (legacy build, its own worker via `?url`, no eval) and
  `pdf-source.ts` turns each page into positioned text (bold/italic from font names), images (placed by tracking the
  content transform, encoded with OffscreenCanvas) and the outline. `pdf-layout.ts` is pure geometry (tested without
  pdf.js): lines → paragraphs (spacing, first-line indent, short sentence-ending lines, cross-page continuation,
  hyphenation), drops repeated headers/footers/page numbers, body size and margins, outline entries → `outlineLevel`,
  centered lines, page breaks when a page ends with ≥ ¼ of the text block empty, bullets → list items, scanned pages.
  Limits: `ManuscriptLimits.maxPages` (server, default 3000). The format is detected by magic bytes (`detectFormat`)
  and sent with `EXTRACTOR_VERSIONS[format]`.
- The DOCX extractor runs in a Web Worker (`docx.worker.ts`, `extract.ts`); cancelling terminates the worker. `upload.ts` sends
  images then chunks (≤ `maxBlocksPerChunk`, ≤ 3 MB JSON), retries network/5xx/429 with backoff, resumes from the
  server's `nextChunk`. The open session is remembered in `sessionStorage` to resume after a reload.
- `pages/admin/AdminSyncPage.vue` (stepper) + `components/sync/*`: review by book, include toggles, conflict choice
  (candidate / new / exclude), slug toggle, doubtful headings → re-analyze, side-by-side compare (`ChapterContent`,
  not yet uploaded images shown from local blob URLs), confirmation, report. Apply is disabled until conflicts and
  errors are resolved (`src/sync/review.ts`, same rule as the backend, which checks again).
- Reorder: `SyncReorderCard.vue` shows `analysis.reorder` (current vs proposed order) with an opt-in toggle
  (`PATCH /decisions {applyDocumentOrder}`, off by default). The back drops the acceptance when a decision changes the
  proposal; the page mirrors that (`sameReorder`). An accepted order alone is enough to apply.
- Report and history: `SyncReportView.vue` (report step and `AdminSyncHistoryPage.vue`, `GET /api/admin/sync/history`)
  shows the counts and lines (`moved`), downloads a CSV (`src/sync/report-csv.ts`: `;` + BOM for Spanish Excel,
  formula-like cells escaped) and the DOCX with markers.
- Markers: `src/sync/docx-markers.ts` adds a Word bookmark `ca_<uuid without dashes>` (Word rejects dashes; the
  extractor accepts both forms) at the start of each chapter heading paragraph of the admin's own `.docx`, after
  `w:pPr`. It re-extracts the same file (SHA-256 and extractor version must match the session) to map the report's
  `headingSeq` to a paragraph (`ExtractionResult.paragraphs`, never uploaded), checks the heading text contains the
  title, never adds a second chapter marker, and copies every other zip entry unchanged. All in the browser.
- Unit tests: `pnpm test` (vitest, `src/sync/__tests__`, DOCX fixtures built with `zipSync`, PDF fixtures written by
  `pdf-fixture.ts` and read with the pdf.js legacy build in Node).

## Structural diff (`src/diff/tiptap-diff.ts`, `components/diff/*`)

- `diffDocuments(before, after)` compares two Tiptap documents of the SAME language block by block (paragraph,
  heading, image, rule, with their container: list item / quote), then word by word inside modified blocks; marks
  (bold, italic, underline, strike), heading level, alignment and image src/alt/width count as changes. Pure and tested
  (`src/diff/__tests__`). No text-diff dependency. Very long documents fall back to an approximate middle section.
- `DocumentDiff.vue`: unified/split (split hidden below `md`; preference in `localStorage['ca-diff-mode']`), context
  folding, stats. Used in `SyncCompareDialog.vue` (tab "Diferencias", informative only: sync decisions stay per
  chapter) and in the adaptation page. **Never diff across languages**: Spanish vs English is the bilingual view.

## AI adaptations (`/admin/relatos/capitulo/:chapterId/ingles`, `/admin/relatos/:storyId/adaptaciones/costes`, `/admin/relatos/:storyId/adaptaciones/titulos`, `/admin/relatos/glosario`)

- Spanish is always the original. `AdminAdaptationPage.vue`: request/regenerate (polls
  `GET /api/admin/adaptation-generations/{id}` every 2 s while QUEUED/RUNNING), pending proposals, bilingual review
  (Spanish `ChapterContent` read-only + English `ChapterEditor`), English diff (current vs selected), Spanish diff
  (source of the current version vs the current original), history, generations (model, tokens, cost), approve /
  discard / publish / unpublish with `editVersion` / `lockVersion` (a 409 reloads). Approving is not publishing.
  Unsaved edits are guarded (route leave, beforeunload, switching versions).
- `AdminAdaptationCostsPage.vue` (cost report and projection), `AdminAdaptationGlossaryPage.vue` (glossary + style
  guide). Types in `src/types/adaptation.ts`; texts in `i18n/*/part_adaptation.json` (parity tested).
- `AdminAiHistoryPage.vue` (`/admin/relatos/historial-ia`, button on the stories page): every AI generation
  (chapters and titles) from `GET /api/admin/adaptation-history`, period presets, status/model filters, totals.
- `AdminAdaptationTitlesPage.vue`: English title/description of the story and its books (AI proposal → edit →
  publish; discard / unpublish; `lockVersion`, a 409 reloads; generations with model, tokens and cost).
- **Public content language = the top `LanguageSwitcher` and nothing else** (`src/i18n/content.ts`:
  `contentLocale`, `contentParams`). `StoriesPage`, `StoryPage` and `ChapterPage` send `?locale=en` (nothing for
  Spanish) and reload when the selector changes. Anything not translated and published comes back in Spanish with its
  `locale` (field by field): the story page marks those chapters with an «ES» badge and the chapter page shows a
  notice; adapted chapters show the adaptation (and outdated) notice. No per-chapter toggle, no `?lang` state.
- `?lang=en|es` on any URL (share links, sitemap) only sets that selector (router `beforeEach`, `chooseLocale`) and is
  removed from the URL. The share button adds `?lang=en` when English is selected.
- Reading progress (`components/stories/progress.ts`) stores slugs only; the story page shows the chapter title in
  the current language (old entries with a stored title still work).
- The OpenAI key lives only in the backend; the front never calls an AI provider (no CSP change needed).

## Content-Security-Policy

`index.html` adds a CSP `<meta>` only in production builds. `connect-src` = self + `API_BASE_URL`; `img-src` allows
GitHub avatars, YouTube thumbnails (`i.ytimg.com`) and Twitch clip thumbnails; `frame-src` the YouTube and Twitch clip
players. **Adding a new external host (script, font, image, API) means
updating the CSP**, or it breaks only in production. `frame-ancestors` and other headers live in `vercel.json`.

## Analytics (Vercel Web Analytics)

`App.vue` mounts `<Analytics>` from `@vercel/analytics/vue` (cookieless page views, tracked per vue-router route).
`beforeSend` drops `/admin*` so the panel is not counted. The script and its beacons are same-origin
(`/_vercel/insights/*`, served by Vercel even with the SPA rewrite), so the CSP needs no change; locally (and in
`quasar dev`) nothing is sent. It must be enabled in the Vercel project (Analytics tab) to collect data.

## Phase 6 (polish)

- `/admin/respaldos`: backups page. Admin downloads go through `composables/download.ts` (axios blob + cookie), never
  a plain `<a href>` to the API (the session cookie would not be sent cross-origin).
- Chapter "Compartir" shares the BACKEND `/share/...` URL (Open Graph for bots), not the front URL.
- Reading progress per story in localStorage (`components/stories/progress.ts`), shown as "Continuar" on the story page.
- Editor uses `@tiptap/extension-typography` (only in edit mode): `--` → —, "…" → «…», `...` → …
- `SITE_URL` (build env) fills absolute Open Graph URLs in `index.html`; `robots.txt` is generated at build and points
  to `${API_BASE_URL}/sitemap.xml`.

## Same-site proxy (Vercel → Railway)

`vercel.json` proxies `/api/*`, `/oauth2/*`, `/login/oauth2/*`, `/share/*` and `/sitemap.xml` to the Railway backend,
and production sets `API_BASE_URL` to the front's own URL. The browser only ever talks to `canal-avuuna.vercel.app`, so
the session cookie is first-party (`SameSite=Lax`): cross-site cookies (`vercel.app` → `railway.app`) were blocked by
browsers and the admin got 401 after logging in. Keep proxy rules ABOVE the SPA catch-all. If the backend URL changes,
update `vercel.json`. Backend `PUBLIC_URL` must be the front URL (OAuth callback goes through the proxy).
