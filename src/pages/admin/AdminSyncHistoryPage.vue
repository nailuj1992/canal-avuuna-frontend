<template>
  <q-page class="ca-page sync-page">
    <q-btn
      flat
      dense
      no-caps
      icon="arrow_back"
      :label="t('sync.history.back')"
      :to="{ name: 'admin-sync', params: { storyId } }"
    />
    <div class="q-my-md">
      <div v-if="storyTitle" class="text-overline text-gold">{{ storyTitle }}</div>
      <h1 class="text-h5 q-my-none">{{ t('sync.history.title') }}</h1>
      <p class="text-muted q-mb-none">{{ t('sync.history.subtitle') }}</p>
    </div>

    <q-banner v-if="error" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ error }}
      <template #action>
        <q-btn flat no-caps :label="t('common.retry')" @click="load" />
      </template>
    </q-banner>
    <div v-if="loading" class="q-pa-lg flex flex-center"><q-spinner size="32px" color="primary" /></div>
    <div v-else-if="!error && entries.length === 0" class="text-muted q-pa-md">{{ t('sync.history.empty') }}</div>

    <q-list v-else bordered separator class="rounded-borders ca-card">
      <q-expansion-item
        v-for="entry in entries"
        :key="entry.session.id"
        :group="'history'"
        @show="open(entry.session.id)"
      >
        <template #header>
          <q-item-section avatar>
            <q-icon :name="entry.session.format === 'PDF' ? 'picture_as_pdf' : 'description'" color="primary" />
          </q-item-section>
          <q-item-section>
            <q-item-label class="ellipsis">{{ entry.session.fileName }}</q-item-label>
            <q-item-label caption>{{ formatDateTime(entry.report?.appliedAt ?? entry.session.updatedAt) }}</q-item-label>
            <q-item-label v-if="entry.report" caption>
              {{
                t('sync.history.summary', {
                  created: entry.report.chaptersCreated,
                  updated: entry.report.chaptersUpdated,
                  moved: entry.report.chaptersMoved ?? 0,
                  unchanged: entry.report.unchanged,
                })
              }}
            </q-item-label>
          </q-item-section>
        </template>
        <q-card flat>
          <q-card-section>
            <div v-if="!details[entry.session.id]" class="flex flex-center q-pa-md">
              <q-spinner size="24px" color="primary" />
            </div>
            <SyncReportView
              v-else-if="details[entry.session.id]?.report"
              :report="details[entry.session.id]!.report!"
              :session="details[entry.session.id]!.session"
            />
          </q-card-section>
        </q-card>
      </q-expansion-item>
    </q-list>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import { formatDateTime } from 'components/videos/format'
import SyncReportView from 'components/sync/SyncReportView.vue'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminStory } from 'src/types/story'
import type { SyncView } from 'src/types/sync'

const { t } = useI18n()
const $q = useQuasar()
const route = useRoute()

const storyId = computed(() => route.params.storyId as string)
const storyTitle = ref<string | null>(null)
const entries = ref<SyncView[]>([])
const details = reactive<Record<string, SyncView>>({})
const loading = ref(true)
const error = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    const { data } = await api.get<ApiEnvelope<SyncView[]>>('/api/admin/sync/history', {
      params: { storyId: storyId.value },
    })
    entries.value = data.data
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
}

/** El informe completo (con el detalle por elemento) se pide al abrirlo. */
async function open(id: string) {
  if (details[id]) return
  try {
    const { data } = await api.get<ApiEnvelope<SyncView>>(`/api/admin/sync/sessions/${id}`)
    details[id] = data.data
  } catch (e) {
    $q.notify({ type: 'negative', message: apiErrorMessage(e) })
  }
}

async function loadStoryTitle() {
  try {
    const { data } = await api.get<ApiEnvelope<AdminStory[]>>('/api/admin/stories')
    storyTitle.value = data.data.find((s) => s.id === storyId.value)?.title ?? null
  } catch {
    // Solo es el encabezado.
  }
}

onMounted(() => {
  void loadStoryTitle()
  void load()
})

watch(storyId, () => {
  void loadStoryTitle()
  void load()
})
</script>
