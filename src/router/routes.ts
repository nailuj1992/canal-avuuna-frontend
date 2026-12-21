import type { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  {
    // Sitio publico: lo ve cualquiera, sin sesion.
    path: '/',
    component: () => import('layouts/PublicLayout.vue'),
    children: [
      { path: '', name: 'home', component: () => import('pages/public/HomePage.vue') },
      {
        path: 'enlaces',
        name: 'links',
        component: () => import('pages/public/LinksPage.vue'),
        meta: { titleKey: 'links.title' },
      },
      {
        path: 'videos',
        name: 'videos',
        component: () => import('pages/public/VideosPage.vue'),
        meta: { titleKey: 'videos.title' },
      },
      {
        path: 'videos/playlist/:playlistId',
        name: 'playlist',
        component: () => import('pages/public/PlaylistPage.vue'),
        meta: { titleKey: 'videos.playlist' },
      },
      {
        path: 'clips',
        name: 'clips',
        component: () => import('pages/public/ClipsPage.vue'),
        meta: { titleKey: 'clips.title' },
      },
      {
        path: 'relatos',
        name: 'stories',
        component: () => import('pages/public/StoriesPage.vue'),
        meta: { titleKey: 'stories.title' },
      },
      {
        // El titulo lo pone la pagina con el del relato.
        path: 'relatos/:storySlug',
        name: 'story',
        component: () => import('pages/public/StoryPage.vue'),
        meta: { titleKey: 'stories.title' },
      },
      {
        // El titulo lo pone la pagina con el del capitulo.
        path: 'relatos/:storySlug/:bookSlug/:chapterSlug',
        name: 'chapter',
        component: () => import('pages/public/ChapterPage.vue'),
        meta: { titleKey: 'stories.title' },
      },
    ],
  },
  {
    path: '/admin/login',
    component: () => import('layouts/BlankLayout.vue'),
    meta: { guestOnly: true, titleKey: 'admin.login.title' },
    children: [{ path: '', name: 'admin-login', component: () => import('pages/admin/AdminLoginPage.vue') }],
  },
  {
    // Panel: solo con sesion de administrador (cookie del back). El guard lo comprueba con GET /api/admin/me.
    path: '/admin',
    component: () => import('layouts/AdminLayout.vue'),
    meta: { requiresAdmin: true, titleKey: 'admin.title' },
    children: [
      { path: '', name: 'admin-home', component: () => import('pages/admin/AdminHomePage.vue') },
      {
        path: 'enlaces',
        name: 'admin-links',
        component: () => import('pages/admin/AdminLinksPage.vue'),
        meta: { titleKey: 'links.admin.title' },
      },
      {
        path: 'youtube',
        name: 'admin-youtube',
        component: () => import('pages/admin/AdminYoutubePage.vue'),
        meta: { titleKey: 'youtube.admin.title' },
      },
      {
        path: 'clips',
        name: 'admin-clips',
        component: () => import('pages/admin/AdminClipsPage.vue'),
        meta: { titleKey: 'clips.admin.title' },
      },
      {
        path: 'relatos',
        name: 'admin-stories',
        component: () => import('pages/admin/AdminStoriesPage.vue'),
        meta: { titleKey: 'stories.admin.title' },
      },
      {
        path: 'relatos/:storyId',
        name: 'admin-story',
        component: () => import('pages/admin/AdminStoryPage.vue'),
        meta: { titleKey: 'stories.admin.title' },
      },
      {
        // Importar un relato nuevo desde un documento (ruta fija: tiene prioridad sobre relatos/:storyId).
        path: 'relatos/sincronizar',
        name: 'admin-sync-new',
        component: () => import('pages/admin/AdminSyncPage.vue'),
        meta: { titleKey: 'sync.titleNew' },
      },
      {
        path: 'relatos/:storyId/sincronizar',
        name: 'admin-sync',
        component: () => import('pages/admin/AdminSyncPage.vue'),
        meta: { titleKey: 'sync.title' },
      },
      {
        path: 'relatos/:storyId/sincronizar/historial',
        name: 'admin-sync-history',
        component: () => import('pages/admin/AdminSyncHistoryPage.vue'),
        meta: { titleKey: 'sync.history.title' },
      },
      {
        path: 'relatos/:storyId/libro/:bookId/nuevo',
        name: 'admin-chapter-new',
        component: () => import('pages/admin/AdminChapterEditorPage.vue'),
        meta: { titleKey: 'stories.admin.editorTitle' },
      },
      {
        // Adaptacion al ingles de un capitulo (el español es siempre el original).
        path: 'relatos/capitulo/:chapterId/ingles',
        name: 'admin-adaptation',
        component: () => import('pages/admin/AdminAdaptationPage.vue'),
        meta: { titleKey: 'adaptation.title' },
      },
      {
        path: 'relatos/:storyId/adaptaciones/costes',
        name: 'admin-adaptation-costs',
        component: () => import('pages/admin/AdminAdaptationCostsPage.vue'),
        meta: { titleKey: 'adaptation.costs.title' },
      },
      {
        // Titulos y descripciones del relato y sus libros en ingles.
        path: 'relatos/:storyId/adaptaciones/titulos',
        name: 'admin-adaptation-titles',
        component: () => import('pages/admin/AdminAdaptationTitlesPage.vue'),
        meta: { titleKey: 'adaptation.titles.title' },
      },
      {
        // Ruta fija: tiene prioridad sobre relatos/:storyId. Todas las generaciones con IA.
        path: 'relatos/historial-ia',
        name: 'admin-ai-history',
        component: () => import('pages/admin/AdminAiHistoryPage.vue'),
        meta: { titleKey: 'adaptation.history.title' },
      },
      {
        // Ruta fija: tiene prioridad sobre relatos/:storyId.
        path: 'relatos/glosario',
        name: 'admin-adaptation-glossary',
        component: () => import('pages/admin/AdminAdaptationGlossaryPage.vue'),
        meta: { titleKey: 'adaptation.glossary.title' },
      },
      {
        path: 'respaldos',
        name: 'admin-backups',
        component: () => import('pages/admin/AdminBackupsPage.vue'),
        meta: { titleKey: 'backups.title' },
      },
      {
        path: 'discord',
        name: 'admin-discord',
        component: () => import('pages/admin/AdminDiscordPage.vue'),
        meta: { titleKey: 'discord.title' },
      },
      {
        path: 'relatos/capitulo/:chapterId',
        name: 'admin-chapter',
        component: () => import('pages/admin/AdminChapterEditorPage.vue'),
        meta: { titleKey: 'stories.admin.editorTitle' },
      },
    ],
  },
  {
    path: '/:catchAll(.*)*',
    component: () => import('layouts/BlankLayout.vue'),
    meta: { titleKey: 'notFound.title' },
    children: [{ path: '', component: () => import('pages/ErrorNotFound.vue') }],
  },
]

export default routes
