<template>
  <q-page class="ca-page">
    <div class="row items-center q-mb-md">
      <div class="col">
        <h1 class="text-h5 q-my-none">{{ t('youtube.admin.title') }}</h1>
        <p class="text-muted q-mb-none">{{ t('youtube.admin.subtitle') }}</p>
      </div>
      <q-btn
        unelevated
        no-caps
        color="primary"
        icon="sync"
        :label="t('youtube.admin.syncNow')"
        :loading="starting || status?.running"
        :disable="!status?.configured"
        @click="startSync"
      >
        <template #loading>
          <q-spinner class="q-mr-sm" />
          {{ t('youtube.admin.syncing') }}
        </template>
      </q-btn>
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('youtube.admin.loadError') }}
      <template #action><q-btn flat no-caps :label="t('links.retry')" @click="load" /></template>
    </q-banner>

    <q-skeleton v-if="!status && !failed" type="rect" height="180px" />

    <template v-if="status">
      <q-banner v-if="!status.configured" rounded class="bg-orange-1 text-orange-10 q-mb-md">
        <template #avatar><q-icon name="key_off" /></template>
        <i18n-t keypath="youtube.admin.notConfigured" tag="span">
          <template #vars><code>YOUTUBE_API_KEY</code> / <code>YOUTUBE_CHANNEL_ID</code></template>
        </i18n-t>
      </q-banner>

      <div class="row q-col-gutter-md q-mb-md">
        <div v-for="stat in stats" :key="stat.label" class="col-12 col-sm-4">
          <div class="ca-card q-pa-lg">
            <div class="text-muted text-caption">{{ t(stat.label) }}</div>
            <div class="text-h4 q-mt-xs">{{ stat.value }}</div>
          </div>
        </div>
      </div>

      <div class="ca-card q-pa-lg">
        <div class="text-subtitle1 text-weight-bold q-mb-sm">{{ t('youtube.admin.latestRun') }}</div>
        <p v-if="!run" class="text-muted q-mb-none">{{ t('youtube.admin.neverRun') }}</p>
        <template v-else>
          <div class="row items-center q-gutter-sm q-mb-sm">
            <q-chip :color="statusColor" text-color="white" dense :icon="statusIcon">
              {{ t(`youtube.admin.status.${run.status}`) }}
            </q-chip>
            <span class="text-muted">
              {{ t(`youtube.admin.trigger.${run.trigger}`) }} · {{ formatDateTime(run.startedAt) }}
              <template v-if="run.finishedAt"> · {{ t('youtube.admin.took', { seconds: seconds(run) }) }}</template>
            </span>
          </div>
          <p v-if="run.status === 'SUCCESS'" class="q-mb-none">
            {{ t('youtube.admin.result', { videos: run.videoCount, shorts: run.shortCount, playlists: run.playlistCount }) }}
          </p>
          <p v-if="run.error" class="text-negative q-mb-none" style="word-break: break-word">{{ run.error }}</p>
        </template>
        <p v-if="status.lastSuccess && status.lastSuccess.id !== run?.id" class="text-muted q-mt-sm q-mb-none">
          {{ t('youtube.admin.lastSuccess', { date: formatDateTime(status.lastSuccess.finishedAt ?? status.lastSuccess.startedAt) }) }}
        </p>
        <q-separator class="q-my-md" />
        <p class="text-muted text-caption q-mb-none">
          {{ t('youtube.admin.schedule') }}
          <a v-if="status.channelUrl" :href="status.channelUrl" target="_blank" rel="noopener noreferrer">
            {{ t('videos.openChannel') }}
          </a>
        </p>
      </div>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import type { SyncRun, YoutubeStatus } from 'src/types/youtube'
import { formatDateTime } from 'components/videos/format'

const POLL_MS = 3000

const { t } = useI18n()
const $q = useQuasar()
const status = ref<YoutubeStatus | null>(null)
const failed = ref(false)
const starting = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

const run = computed(() => status.value?.latestRun ?? null)
const stats = computed(() => [
  { label: 'youtube.admin.videos', value: status.value?.videoCount ?? 0 },
  { label: 'youtube.admin.shorts', value: status.value?.shortCount ?? 0 },
  { label: 'youtube.admin.playlists', value: status.value?.playlistCount ?? 0 },
])
const statusColor = computed(() =>
  run.value?.status === 'SUCCESS' ? 'positive' : run.value?.status === 'FAILED' ? 'negative' : 'info',
)
const statusIcon = computed(() =>
  run.value?.status === 'SUCCESS' ? 'check' : run.value?.status === 'FAILED' ? 'error_outline' : 'sync',
)

function seconds(r: SyncRun) {
  if (!r.finishedAt) return 0
  return Math.max(0, Math.round((Date.parse(r.finishedAt) - Date.parse(r.startedAt)) / 1000))
}

async function load() {
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<YoutubeStatus>>('/api/admin/youtube/status')
    const wasRunning = status.value?.running
    status.value = data.data
    if (wasRunning && !data.data.running) {
      const latest = data.data.latestRun
      $q.notify(
        latest?.status === 'SUCCESS'
          ? { type: 'positive', message: t('youtube.admin.finished') }
          : { type: 'negative', message: t('youtube.admin.failedRun') },
      )
    }
  } catch {
    failed.value = true
  }
  schedulePoll()
}

/** Mientras haya una corrida en curso se consulta el estado cada pocos segundos. */
function schedulePoll() {
  if (timer) clearTimeout(timer)
  timer = status.value?.running ? setTimeout(() => void load(), POLL_MS) : null
}

async function startSync() {
  starting.value = true
  try {
    await api.post('/api/admin/youtube/sync')
    if (status.value) status.value = { ...status.value, running: true }
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    starting.value = false
    await load()
  }
}

onMounted(load)
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})
</script>
