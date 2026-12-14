<template>
  <q-page class="ca-page clips-page">
    <header class="row items-end q-col-gutter-md q-mb-md">
      <div class="col-12 col-sm">
        <h1 class="text-h4 q-mb-xs q-mt-none">{{ t('clips.title') }}</h1>
        <p class="text-muted q-mb-none">
          <template v-if="info">{{ t('clips.summary', { count: info.clipCount }, info.clipCount) }}</template>
        </p>
      </div>
      <div v-if="info?.channel" class="col-12 col-sm-auto">
        <q-btn
          unelevated
          no-caps
          class="clips-page__twitch"
          :icon="fabTwitch"
          :label="t('clips.openChannel')"
          :href="info.channel.url"
          target="_blank"
          rel="noopener noreferrer"
        />
      </div>
    </header>

    <div class="row items-center justify-end no-wrap q-mb-lg clips-page__bar">
      <q-btn-toggle
        :model-value="order"
        no-caps
        unelevated
        dense
        rounded
        toggle-color="primary"
        class="q-mb-sm"
        :options="[
          { value: 'popular', label: t('clips.order.popular'), icon: 'local_fire_department' },
          { value: 'recent', label: t('clips.order.recent'), icon: 'schedule' },
        ]"
        @update:model-value="setOrder"
      />
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('clips.loadError') }}
      <template #action><q-btn flat no-caps :label="t('links.retry')" @click="reload" /></template>
    </q-banner>

    <div v-if="loading && clips.length === 0" class="video-grid">
      <q-skeleton v-for="n in 8" :key="n" type="rect" class="clips-page__skeleton" />
    </div>
    <p v-else-if="!failed && clips.length === 0" class="text-muted text-center q-py-xl">{{ t('clips.empty') }}</p>
    <div v-else class="video-grid">
      <ClipCard v-for="clip in clips" :key="clip.id" :clip="clip" @play="playing = $event" />
    </div>

    <div v-if="hasMore" class="text-center q-mt-xl">
      <q-btn outline no-caps color="primary" :loading="loading" :label="t('videos.loadMore')" @click="loadMore" />
    </div>

    <p v-if="info?.lastSyncedAt" class="text-muted text-caption text-center q-mt-xl q-mb-none">
      {{ t('videos.lastSynced', { date: formatDateTime(info.lastSyncedAt) }) }}
    </p>

    <ClipPlayerDialog v-model="playing" />
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { fabTwitch } from '@quasar/extras/fontawesome-v6'
import { api } from 'boot/axios'
import type { ApiEnvelope } from 'src/types/api'
import type { Page } from 'src/types/youtube'
import type { Clip, ClipOrder, ClipsInfo } from 'src/types/clips'
import ClipCard from 'components/clips/ClipCard.vue'
import ClipPlayerDialog from 'components/clips/ClipPlayerDialog.vue'
import { formatDateTime } from 'components/videos/format'

const PAGE_SIZE = 24

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

// Orden en la URL (?order=recent): se puede compartir. Por defecto, los mas vistos.
const order = computed<ClipOrder>(() => (route.query.order === 'recent' ? 'recent' : 'popular'))

const info = ref<ClipsInfo | null>(null)
const clips = ref<Clip[]>([])
const playing = ref<Clip | null>(null)
const page = ref(0)
const hasMore = ref(false)
const loading = ref(false)
const failed = ref(false)
// Descarta respuestas de un orden que ya no se esta viendo.
let requestId = 0

function setOrder(value: ClipOrder) {
  void router.replace({ query: { ...route.query, order: value === 'recent' ? 'recent' : undefined } })
}

async function fetchClips(pageNumber: number) {
  const id = ++requestId
  loading.value = true
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<Page<Clip>>>('/api/public/clips', {
      params: { order: order.value, page: pageNumber, size: PAGE_SIZE },
    })
    if (id !== requestId) return
    clips.value = pageNumber === 0 ? data.data.items : [...clips.value, ...data.data.items]
    page.value = pageNumber
    hasMore.value = data.data.hasMore
  } catch {
    if (id === requestId) failed.value = true
  } finally {
    if (id === requestId) loading.value = false
  }
}

function reload() {
  clips.value = []
  hasMore.value = false
  void fetchClips(0)
}

function loadMore() {
  void fetchClips(page.value + 1)
}

watch(order, reload)

onMounted(async () => {
  reload()
  try {
    const { data } = await api.get<ApiEnvelope<ClipsInfo>>('/api/public/clips/info')
    info.value = data.data
  } catch {
    // la cabecera es opcional: sin ella la pagina sigue funcionando
  }
})
</script>

<style lang="scss">
.clips-page {
  max-width: 1200px;

  &__bar {
    border-bottom: 1px solid var(--ca-border);
  }

  &__twitch {
    background: #9146ff;
    color: #fff;
  }

  &__skeleton {
    aspect-ratio: 16 / 9;
    height: auto !important;
    border-radius: 12px;
  }
}
</style>
