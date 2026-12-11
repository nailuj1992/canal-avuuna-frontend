<template>
  <q-page class="ca-page videos-page">
    <q-btn flat no-caps dense icon="arrow_back" :label="t('videos.backToPlaylists')" to="/videos?tab=playlists" class="q-mb-md" />

    <div v-if="loading" class="column q-gutter-md">
      <q-skeleton type="text" width="40%" height="40px" />
      <div class="video-grid">
        <q-skeleton v-for="n in 6" :key="n" type="rect" class="videos-page__skeleton" />
      </div>
    </div>

    <div v-else-if="notFound" class="text-center q-py-xl">
      <h1 class="text-h5">{{ t('videos.playlistNotFound') }}</h1>
    </div>

    <q-banner v-else-if="failed" rounded class="bg-negative text-white" role="alert">
      {{ t('videos.loadError') }}
      <template #action><q-btn flat no-caps :label="t('links.retry')" @click="load" /></template>
    </q-banner>

    <template v-else-if="detail">
      <header class="q-mb-lg">
        <div class="text-gold text-weight-bold text-caption text-uppercase">{{ t('videos.playlist') }}</div>
        <h1 class="text-h4 q-my-xs">{{ detail.playlist.title }}</h1>
        <p class="text-muted q-mb-sm">
          {{ t('videos.videoCount', { count: detail.videos.length }, detail.videos.length) }}
        </p>
        <p v-if="detail.playlist.description" class="playlist-description">{{ detail.playlist.description }}</p>
      </header>
      <VideoGrid :videos="detail.videos" />
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { api } from 'boot/axios'
import type { ApiEnvelope } from 'src/types/api'
import type { PlaylistDetail } from 'src/types/youtube'
import VideoGrid from 'components/videos/VideoGrid.vue'

const { t } = useI18n()
const route = useRoute()
const detail = ref<PlaylistDetail | null>(null)
const loading = ref(true)
const failed = ref(false)
const notFound = ref(false)

async function load() {
  loading.value = true
  failed.value = false
  notFound.value = false
  try {
    const id = encodeURIComponent(String(route.params.playlistId))
    const { data } = await api.get<ApiEnvelope<PlaylistDetail>>(`/api/public/playlists/${id}`)
    detail.value = data.data
    document.title = `${data.data.playlist.title} · ${t('site.name')}`
  } catch (error) {
    if ((error as { response?: { status?: number } }).response?.status === 404) notFound.value = true
    else failed.value = true
  } finally {
    loading.value = false
  }
}

watch(() => route.params.playlistId, load, { immediate: true })
</script>

<style lang="scss">
.playlist-description {
  white-space: pre-line;
  max-width: 760px;
  color: var(--ca-muted);
}
</style>
