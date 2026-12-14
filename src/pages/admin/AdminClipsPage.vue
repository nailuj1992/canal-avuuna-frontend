<template>
  <q-page class="ca-page admin-clips">
    <div class="row items-center q-mb-md">
      <div class="col">
        <h1 class="text-h5 q-my-none">{{ t('clips.admin.title') }}</h1>
        <p class="text-muted q-mb-none">{{ t('clips.admin.subtitle') }}</p>
      </div>
      <q-btn
        unelevated
        no-caps
        color="primary"
        icon="sync"
        :label="t('clips.admin.syncNow')"
        :loading="busy === 'sync'"
        :disable="!status?.configured || !status?.channel || !!busy"
        @click="syncNow"
      />
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('clips.admin.loadError') }}
      <template #action><q-btn flat no-caps :label="t('links.retry')" @click="loadAll" /></template>
    </q-banner>

    <q-skeleton v-if="!status && !failed" type="rect" height="180px" />

    <template v-if="status">
      <q-banner v-if="!status.configured" rounded class="bg-orange-1 text-orange-10 q-mb-md">
        <template #avatar><q-icon name="key_off" /></template>
        <i18n-t keypath="discord.twitch.notConfigured" tag="span">
          <template #vars><code>TWITCH_CLIENT_ID</code> / <code>TWITCH_CLIENT_SECRET</code></template>
        </i18n-t>
      </q-banner>

      <div class="ca-card q-pa-lg q-mb-md">
        <div class="text-subtitle1 text-weight-bold q-mb-sm">
          <q-icon :name="fabTwitch" style="color: #9146ff" /> {{ t('clips.admin.channel') }}
        </div>

        <div v-if="status.channel && !editing" class="row items-center q-col-gutter-sm">
          <div class="col-12 col-sm">
            <a :href="status.channel.url" target="_blank" rel="noopener noreferrer" class="text-weight-medium">
              twitch.tv/{{ status.channel.login }}
            </a>
            <div class="text-caption text-muted">{{ t('clips.admin.channelHint') }}</div>
          </div>
          <div class="col-12 col-sm-auto row q-gutter-xs">
            <q-btn flat dense no-caps color="primary" icon="edit" :label="t('discord.twitch.change')" :disable="!!busy"
              @click="startEditing" />
            <q-btn flat dense no-caps color="negative" icon="link_off" :label="t('discord.twitch.disconnect')"
              :loading="busy === 'disconnect'" :disable="!!busy" @click="confirmDisconnect" />
          </div>
        </div>

        <q-form v-else class="row items-start q-col-gutter-sm" @submit.prevent="connect">
          <div class="col-12 col-sm">
            <q-input
              v-model="login"
              outlined
              dense
              maxlength="25"
              autocomplete="off"
              prefix="twitch.tv/"
              :label="t('discord.twitch.login')"
              :hint="t('clips.admin.connectHint')"
              :disable="!status.configured"
              :rules="[(v: string) => LOGIN.test(v.trim()) || t('discord.twitch.invalid')]"
            />
          </div>
          <div class="col-12 col-sm-auto row q-gutter-sm">
            <q-btn type="submit" unelevated no-caps color="primary" :label="t('discord.twitch.connect')"
              :loading="busy === 'connect'" :disable="!status.configured || !!busy" />
            <q-btn v-if="editing" flat no-caps :label="t('common.cancel')" :disable="!!busy" @click="editing = false" />
          </div>
        </q-form>

        <q-separator class="q-my-md" />
        <div class="row q-col-gutter-md">
          <div class="col-6 col-sm-3">
            <div class="text-muted text-caption">{{ t('clips.admin.total') }}</div>
            <div class="text-h5">{{ status.clipCount }}</div>
          </div>
          <div class="col-6 col-sm-3">
            <div class="text-muted text-caption">{{ t('clips.admin.hidden') }}</div>
            <div class="text-h5">{{ status.hiddenCount }}</div>
          </div>
          <div class="col-12 col-sm-6">
            <div class="text-muted text-caption">{{ t('clips.admin.lastSync') }}</div>
            <div v-if="status.lastSuccessAt">{{ formatDateTime(status.lastSuccessAt) }}</div>
            <div v-else class="text-muted">{{ t('clips.admin.neverSynced') }}</div>
          </div>
        </div>
        <p v-if="status.lastError" class="text-negative q-mt-sm q-mb-none" style="word-break: break-word">
          {{ t('clips.admin.lastError', { date: formatDateTime(status.lastRunAt ?? '') }) }} {{ status.lastError }}
        </p>
        <p class="text-muted text-caption q-mt-sm q-mb-none">{{ t('clips.admin.schedule') }}</p>
      </div>

      <template v-if="status.channel">
        <div class="row items-center q-mb-md">
          <div class="col text-subtitle1 text-weight-bold">{{ t('clips.admin.list') }}</div>
          <q-btn-toggle
            v-model="order"
            no-caps
            unelevated
            dense
            rounded
            toggle-color="primary"
            :options="[
              { value: 'popular', label: t('clips.order.popular') },
              { value: 'recent', label: t('clips.order.recent') },
            ]"
          />
        </div>
        <p class="text-muted text-caption">{{ t('clips.admin.hideHint') }}</p>

        <p v-if="!loadingClips && clips.length === 0" class="text-muted text-center q-py-lg">{{ t('clips.empty') }}</p>
        <div class="video-grid">
          <div v-for="clip in clips" :key="clip.id" class="admin-clips__item">
            <ClipCard :clip="clip" show-hidden @play="playing = $event" />
            <q-toggle
              :model-value="!clip.hidden"
              dense
              color="positive"
              :label="clip.hidden ? t('clips.admin.hiddenLabel') : t('clips.admin.visibleLabel')"
              :disable="toggling.has(clip.id)"
              @update:model-value="(visible: boolean) => setHidden(clip, !visible)"
            />
          </div>
        </div>
        <div v-if="hasMore" class="text-center q-mt-lg">
          <q-btn outline no-caps color="primary" :loading="loadingClips" :label="t('videos.loadMore')"
            @click="loadClips(page + 1)" />
        </div>
      </template>
    </template>

    <ClipPlayerDialog v-model="playing" />
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { fabTwitch } from '@quasar/extras/fontawesome-v6'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import type { Page } from 'src/types/youtube'
import type { Clip, ClipOrder, ClipsStatus } from 'src/types/clips'
import ClipCard from 'components/clips/ClipCard.vue'
import ClipPlayerDialog from 'components/clips/ClipPlayerDialog.vue'
import { formatDateTime } from 'components/videos/format'

/** Nombres de usuario de Twitch. */
const LOGIN = /^[a-zA-Z0-9_]{3,25}$/
const PAGE_SIZE = 24

const { t } = useI18n()
const $q = useQuasar()
const status = ref<ClipsStatus | null>(null)
const failed = ref(false)
const busy = ref<'sync' | 'connect' | 'disconnect' | null>(null)
const editing = ref(false)
const login = ref('')
const order = ref<ClipOrder>('popular')
const clips = ref<Clip[]>([])
const page = ref(0)
const hasMore = ref(false)
const loadingClips = ref(false)
const toggling = reactive(new Set<string>())
const playing = ref<Clip | null>(null)
let requestId = 0

async function loadStatus() {
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<ClipsStatus>>('/api/admin/clips/status')
    status.value = data.data
  } catch {
    failed.value = true
  }
}

async function loadClips(pageNumber: number) {
  const id = ++requestId
  loadingClips.value = true
  try {
    const { data } = await api.get<ApiEnvelope<Page<Clip>>>('/api/admin/clips', {
      params: { order: order.value, page: pageNumber, size: PAGE_SIZE },
    })
    if (id !== requestId) return
    clips.value = pageNumber === 0 ? data.data.items : [...clips.value, ...data.data.items]
    page.value = pageNumber
    hasMore.value = data.data.hasMore
  } catch (error) {
    if (id === requestId) $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    if (id === requestId) loadingClips.value = false
  }
}

async function loadAll() {
  await loadStatus()
  if (status.value?.channel) await loadClips(0)
}

/** Las acciones devuelven el estado nuevo; luego se recarga la lista. */
async function act(kind: 'sync' | 'connect' | 'disconnect', request: () => Promise<{ data: ApiEnvelope<ClipsStatus> }>,
  success: string) {
  busy.value = kind
  try {
    const { data } = await request()
    status.value = data.data
    editing.value = false
    if (data.data.lastError && kind !== 'disconnect') {
      $q.notify({ type: 'warning', message: t('clips.admin.syncFailed') })
    } else {
      $q.notify({ type: 'positive', message: success })
    }
    clips.value = []
    if (data.data.channel) await loadClips(0)
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    busy.value = null
  }
}

function syncNow() {
  void act('sync', () => api.post<ApiEnvelope<ClipsStatus>>('/api/admin/clips/sync'), t('clips.admin.synced'))
}

function connect() {
  const value = login.value.trim()
  if (!LOGIN.test(value)) return
  void act('connect', () => api.put<ApiEnvelope<ClipsStatus>>(`/api/admin/clips/channel/${encodeURIComponent(value)}`),
    t('clips.admin.connected'))
}

function startEditing() {
  login.value = status.value?.channel?.login ?? ''
  editing.value = true
}

function confirmDisconnect() {
  $q.dialog({
    title: t('clips.admin.disconnectTitle'),
    message: t('clips.admin.disconnectText'),
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { color: 'negative', noCaps: true, unelevated: true, label: t('discord.twitch.disconnect') },
    persistent: true,
  }).onOk(() => {
    void act('disconnect', () => api.delete<ApiEnvelope<ClipsStatus>>('/api/admin/clips/channel'),
      t('clips.admin.disconnected'))
  })
}

async function setHidden(clip: Clip, hidden: boolean) {
  toggling.add(clip.id)
  try {
    const { data } = await api.put<ApiEnvelope<ClipsStatus>>(
      `/api/admin/clips/${encodeURIComponent(clip.id)}/hidden`, { hidden })
    clip.hidden = hidden
    status.value = data.data
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    toggling.delete(clip.id)
  }
}

watch(order, () => {
  clips.value = []
  void loadClips(0)
})

onMounted(loadAll)
</script>

<style lang="scss">
.admin-clips__item {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
</style>
