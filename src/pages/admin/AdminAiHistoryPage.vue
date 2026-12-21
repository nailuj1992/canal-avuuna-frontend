<template>
  <q-page class="ca-page">
    <q-btn flat dense no-caps icon="arrow_back" :label="t('adaptation.history.back')" :to="{ name: 'admin-stories' }" />
    <div class="q-my-md">
      <div class="text-overline text-gold">{{ t('adaptation.title') }}</div>
      <h1 class="text-h5 q-my-none">{{ t('adaptation.history.title') }}</h1>
      <p class="text-muted q-mt-sm q-mb-none">{{ t('adaptation.history.intro') }}</p>
    </div>

    <div class="row q-col-gutter-sm q-mb-md items-end">
      <div class="col-12 col-sm-auto">
        <q-btn-toggle
          v-model="days"
          no-caps
          unelevated
          toggle-color="primary"
          :aria-label="t('adaptation.history.period')"
          :options="PERIODS.map((n) => ({ value: n, label: t('adaptation.history.lastDays', { n }) }))"
        />
      </div>
      <div class="col-6 col-sm-3">
        <q-select
          v-model="status"
          outlined
          dense
          emit-value
          map-options
          :label="t('adaptation.col.status')"
          :options="statusOptions"
        />
      </div>
      <div class="col-6 col-sm-3">
        <q-select
          v-model="model"
          outlined
          dense
          emit-value
          map-options
          :label="t('adaptation.col.model')"
          :options="modelOptions"
        />
      </div>
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('adaptation.history.loadError') }}
      <template #action><q-btn flat no-caps :label="t('common.retry')" @click="load" /></template>
    </q-banner>

    <div v-if="loading && !history" class="column q-gutter-md">
      <q-skeleton type="rect" height="90px" />
      <q-skeleton type="rect" height="300px" />
    </div>

    <template v-else-if="history">
      <div class="history-stats q-mb-md">
        <div class="ca-card q-pa-md">
          <div class="text-caption text-muted">{{ t('adaptation.history.generations') }}</div>
          <div class="text-h6">{{ num(history.generations) }}</div>
          <div class="text-caption text-muted">
            {{ t('adaptation.history.succeededFailed', { ok: num(history.succeeded), ko: num(history.failed) }) }}
          </div>
        </div>
        <div class="ca-card q-pa-md">
          <div class="text-caption text-muted">{{ t('adaptation.costs.tokens') }}</div>
          <div class="text-h6">{{ num(history.inputTokens) }} / {{ num(history.outputTokens) }}</div>
        </div>
        <div class="ca-card q-pa-md">
          <div class="text-caption text-muted">{{ t('adaptation.costs.totalCost') }}</div>
          <div class="text-h6">{{ formatCost(history.estimatedCost) }}</div>
        </div>
      </div>

      <q-banner v-if="history.truncated" rounded dense class="ca-card q-mb-md" role="status">
        <template #avatar><q-icon name="info" color="warning" /></template>
        {{ t('adaptation.history.truncated', { n: num(history.entries.length) }) }}
      </q-banner>

      <q-table
        flat
        dense
        :rows="history.entries"
        :columns="columns"
        row-key="id"
        :loading="loading"
        :pagination="{ rowsPerPage: 50 }"
        :no-data-label="t('adaptation.history.empty')"
      >
        <template #body-cell-what="props">
          <q-td :props="props">
            <div class="text-caption text-muted">{{ t(`adaptation.history.kind.${props.row.kind}`) }}</div>
            <router-link v-if="linkTo(props.row)" :to="linkTo(props.row)!">
              {{ props.row.title ?? t('adaptation.history.deleted') }}
            </router-link>
            <span v-else class="text-muted">{{ props.row.title ?? t('adaptation.history.deleted') }}</span>
            <div v-if="props.row.storyTitle && props.row.kind !== 'STORY'" class="text-caption text-muted">
              {{ props.row.storyTitle }}
            </div>
          </q-td>
        </template>
        <template #body-cell-status="props">
          <q-td :props="props">
            <q-badge
              :color="STATUS_COLOR[props.row.status as GenerationStatus]"
              :label="t(`adaptation.generationStatus.${props.row.status}`)"
            />
            <div v-if="props.row.errorMessage" class="text-caption text-negative history-error">
              {{ props.row.errorMessage }}
            </div>
          </q-td>
        </template>
      </q-table>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { QTableColumn } from 'quasar'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'
import { api } from 'boot/axios'
import type { ApiEnvelope } from 'src/types/api'
import { formatCost, type AiHistory, type AiHistoryEntry, type GenerationStatus } from 'src/types/adaptation'
import { formatDateTime } from 'components/videos/format'

const PERIODS = [7, 30, 90, 365]
const STATUS_COLOR: Record<GenerationStatus, string> = {
  QUEUED: 'grey-7',
  RUNNING: 'primary',
  SUCCEEDED: 'positive',
  FAILED: 'negative',
}

const { t, locale } = useI18n()
const history = ref<AiHistory | null>(null)
const loading = ref(true)
const failed = ref(false)
const days = ref(30)
const status = ref<GenerationStatus | null>(null)
const model = ref<string | null>(null)
/** Modelos vistos en el periodo (el filtro de modelo no los reduce). */
const models = ref<string[]>([])

const num = (n: number) => new Intl.NumberFormat(locale.value).format(n)

const statusOptions = computed(() => [
  { value: null, label: t('adaptation.history.all') },
  ...(['SUCCEEDED', 'FAILED', 'RUNNING', 'QUEUED'] as GenerationStatus[]).map((s) => ({
    value: s,
    label: t(`adaptation.generationStatus.${s}`),
  })),
])
const modelOptions = computed(() => [
  { value: null, label: t('adaptation.history.all') },
  ...models.value.map((m) => ({ value: m, label: m })),
])

/** Al capitulo (su adaptacion) o a los titulos del relato. */
function linkTo(entry: AiHistoryEntry): RouteLocationRaw | null {
  if (entry.kind === 'CHAPTER') {
    return entry.entityId && entry.title ? { name: 'admin-adaptation', params: { chapterId: entry.entityId } } : null
  }
  return entry.storyId ? { name: 'admin-adaptation-titles', params: { storyId: entry.storyId } } : null
}

const columns = computed<QTableColumn<AiHistoryEntry>[]>(() => [
  { name: 'date', label: t('adaptation.col.date'), field: (e) => formatDateTime(e.createdAt), align: 'left' },
  { name: 'what', label: t('adaptation.history.what'), field: 'title', align: 'left' },
  { name: 'status', label: t('adaptation.col.status'), field: 'status', align: 'left' },
  { name: 'model', label: t('adaptation.col.model'), field: (e) => `${e.model} · ${e.promptVersion}`, align: 'left' },
  {
    name: 'calls',
    label: t('adaptation.history.calls'),
    field: (e) => (e.kind === 'CHAPTER' ? `${e.attempts} / ${e.segments}` : `${e.attempts}`),
    align: 'right',
  },
  {
    name: 'tokens',
    label: t('adaptation.col.tokens'),
    field: (e) => `${num(e.inputTokens)} / ${num(e.outputTokens)}`,
    align: 'right',
  },
  { name: 'cost', label: t('adaptation.col.cost'), field: (e) => formatCost(e.estimatedCost), align: 'right' },
])

async function load() {
  loading.value = true
  failed.value = false
  try {
    const to = new Date()
    const from = new Date(to.getTime() - days.value * 24 * 60 * 60 * 1000)
    const params: Record<string, string> = { from: from.toISOString(), to: to.toISOString() }
    if (status.value) params.status = status.value
    if (model.value) params.model = model.value
    const { data } = await api.get<ApiEnvelope<AiHistory>>('/api/admin/adaptation-history', { params })
    history.value = data.data
    models.value = data.data.models
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

watch([days, status, model], load, { immediate: true })
</script>

<style lang="scss">
.history-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}

.history-error {
  max-width: 360px;
  white-space: normal;
}
</style>
