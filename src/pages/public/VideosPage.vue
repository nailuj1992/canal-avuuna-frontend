<template>
  <q-page class="ca-page videos-page">
    <header class="row items-end q-col-gutter-md q-mb-md">
      <div class="col-12 col-sm">
        <h1 class="text-h4 q-mb-xs q-mt-none">{{ t('videos.title') }}</h1>
        <p class="text-muted q-mb-none">
          <template v-if="info">
            {{ t('videos.summary', { videos: info.videoCount, shorts: info.shortCount, playlists: info.playlistCount }) }}
          </template>
        </p>
      </div>
      <div v-if="info?.channelUrl" class="col-12 col-sm-auto">
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="smart_display"
          :label="t('videos.openChannel')"
          :href="info.channelUrl"
          target="_blank"
          rel="noopener noreferrer"
        />
      </div>
    </header>

    <div class="row items-center no-wrap q-mb-lg videos-page__bar">
      <q-tabs
        :model-value="tab"
        dense
        no-caps
        inline-label
        align="left"
        active-color="primary"
        indicator-color="secondary"
        class="col"
        @update:model-value="setTab"
      >
        <q-tab name="videos" :icon="$q.screen.gt.xs ? 'smart_display' : undefined" :label="t('videos.tabs.videos')" />
        <q-tab name="shorts" :icon="$q.screen.gt.xs ? 'bolt' : undefined" :label="t('videos.tabs.shorts')" />
        <q-tab name="playlists" :icon="$q.screen.gt.xs ? 'playlist_play' : undefined" :label="t('videos.tabs.playlists')" />
      </q-tabs>
      <q-btn
        v-if="tab !== 'playlists'"
        flat
        no-caps
        dense
        :icon="newestFirst ? 'south' : 'north'"
        :label="$q.screen.gt.xs ? orderLabel : undefined"
        :aria-label="orderLabel"
        @click="toggleOrder"
      >
        <q-tooltip v-if="!$q.screen.gt.xs">{{ orderLabel }}</q-tooltip>
      </q-btn>
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('videos.loadError') }}
      <template #action><q-btn flat no-caps :label="t('links.retry')" @click="reload" /></template>
    </q-banner>

    <template v-if="tab === 'playlists'">
      <div v-if="loading" class="video-grid">
        <q-skeleton v-for="n in 6" :key="n" type="rect" class="videos-page__skeleton" />
      </div>
      <p v-else-if="!failed && playlists.length === 0" class="text-muted text-center q-py-xl">
        {{ t('videos.noPlaylists') }}
      </p>
      <div v-else class="video-grid">
        <PlaylistCard v-for="playlist in playlists" :key="playlist.id" :playlist="playlist" />
      </div>
    </template>

    <template v-else>
      <div v-if="loading && videos.length === 0" class="video-grid" :class="{ 'video-grid--shorts': tab === 'shorts' }">
        <q-skeleton
          v-for="n in 8"
          :key="n"
          type="rect"
          class="videos-page__skeleton"
          :class="{ 'videos-page__skeleton--short': tab === 'shorts' }"
        />
      </div>
      <p v-else-if="!failed && videos.length === 0" class="text-muted text-center q-py-xl">
        {{ tab === 'shorts' ? t('videos.noShorts') : t('videos.noVideos') }}
      </p>
      <VideoGrid v-else :videos="videos" :shorts="tab === 'shorts'" />

      <div v-if="hasMore" class="text-center q-mt-xl">
        <q-btn outline no-caps color="primary" :loading="loading" :label="t('videos.loadMore')" @click="loadMore" />
      </div>
    </template>

    <p v-if="info?.lastSyncedAt" class="text-muted text-caption text-center q-mt-xl q-mb-none">
      {{ t('videos.lastSynced', { date: formatDateTime(info.lastSyncedAt) }) }}
    </p>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { api } from 'boot/axios'
import type { ApiEnvelope } from 'src/types/api'
import type { CatalogInfo, Page, PlaylistInfo, Video } from 'src/types/youtube'
import PlaylistCard from 'components/videos/PlaylistCard.vue'
import VideoGrid from 'components/videos/VideoGrid.vue'
import { formatDateTime } from 'components/videos/format'

type Tab = 'videos' | 'shorts' | 'playlists'
const PAGE_SIZE = 24

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

// Pestaña y orden en la URL (?tab=shorts&order=oldest): se pueden compartir y sobreviven a "atrás".
const tab = computed<Tab>(() => {
  const value = route.query.tab
  return value === 'shorts' || value === 'playlists' ? value : 'videos'
})
const newestFirst = computed(() => route.query.order !== 'oldest')
const orderLabel = computed(() => (newestFirst.value ? t('videos.newestFirst') : t('videos.oldestFirst')))

const info = ref<CatalogInfo | null>(null)
const videos = ref<Video[]>([])
const playlists = ref<PlaylistInfo[]>([])
const page = ref(0)
const hasMore = ref(false)
const loading = ref(false)
const failed = ref(false)
// Descarta respuestas de una pestaña que ya no se esta viendo (cambios rapidos de pestaña u orden).
let requestId = 0

function setTab(value: Tab) {
  void router.replace({ query: { ...route.query, tab: value === 'videos' ? undefined : value } })
}

function toggleOrder() {
  void router.replace({ query: { ...route.query, order: newestFirst.value ? 'oldest' : undefined } })
}

async function fetchVideos(pageNumber: number) {
  const id = ++requestId
  loading.value = true
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<Page<Video>>>('/api/public/videos', {
      params: {
        kind: tab.value === 'shorts' ? 'short' : 'video',
        order: newestFirst.value ? 'newest' : 'oldest',
        page: pageNumber,
        size: PAGE_SIZE,
      },
    })
    if (id !== requestId) return
    videos.value = pageNumber === 0 ? data.data.items : [...videos.value, ...data.data.items]
    page.value = pageNumber
    hasMore.value = data.data.hasMore
  } catch {
    if (id === requestId) failed.value = true
  } finally {
    if (id === requestId) loading.value = false
  }
}

async function fetchPlaylists() {
  const id = ++requestId
  loading.value = true
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<PlaylistInfo[]>>('/api/public/playlists')
    if (id === requestId) playlists.value = data.data
  } catch {
    if (id === requestId) failed.value = true
  } finally {
    if (id === requestId) loading.value = false
  }
}

function reload() {
  if (tab.value === 'playlists') {
    void fetchPlaylists()
  } else {
    videos.value = []
    hasMore.value = false
    void fetchVideos(0)
  }
}

function loadMore() {
  void fetchVideos(page.value + 1)
}

watch([tab, newestFirst], reload)

onMounted(async () => {
  reload()
  try {
    const { data } = await api.get<ApiEnvelope<CatalogInfo>>('/api/public/youtube')
    info.value = data.data
  } catch {
    // la cabecera es opcional: sin ella la pagina sigue funcionando
  }
})
</script>

<style lang="scss">
.videos-page {
  max-width: 1200px;

  &__bar {
    border-bottom: 1px solid var(--ca-border);
  }

  &__skeleton {
    aspect-ratio: 16 / 9;
    height: auto !important;
    border-radius: 12px;

    &--short {
      aspect-ratio: 9 / 16;
    }
  }
}
</style>
