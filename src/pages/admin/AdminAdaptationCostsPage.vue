<template>
  <q-page class="ca-page">
    <q-btn
      flat
      dense
      no-caps
      icon="arrow_back"
      :label="t('stories.admin.backToStory')"
      :to="{ name: 'admin-story', params: { storyId } }"
    />
    <div class="q-my-md">
      <div class="text-overline text-gold">{{ t('adaptation.title') }}</div>
      <h1 class="text-h5 q-my-none">{{ t('adaptation.costs.title') }}</h1>
      <p class="text-muted q-mt-sm q-mb-none">{{ t('adaptation.costs.intro') }}</p>
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('adaptation.costs.loadError') }}
      <template #action><q-btn flat no-caps :label="t('common.retry')" @click="load" /></template>
    </q-banner>

    <div v-if="loading" class="column q-gutter-md">
      <q-skeleton type="rect" height="90px" />
      <q-skeleton type="rect" height="300px" />
    </div>

    <template v-else-if="report">
      <q-banner v-if="!report.pricesConfigured" rounded class="ca-card q-mb-md" role="status">
        <template #avatar><q-icon name="info" color="warning" /></template>
        {{ t('adaptation.pricesMissing') }}
      </q-banner>

      <div class="cost-stats q-mb-md">
        <div class="ca-card q-pa-md">
          <div class="text-caption text-muted">{{ t('adaptation.costs.totalCost') }}</div>
          <div class="text-h6">{{ formatCost(report.totalCost) }}</div>
        </div>
        <div class="ca-card q-pa-md">
          <div class="text-caption text-muted">{{ t('adaptation.costs.generations') }}</div>
          <div class="text-h6">{{ report.totalGenerations }}</div>
        </div>
        <div class="ca-card q-pa-md">
          <div class="text-caption text-muted">{{ t('adaptation.costs.tokens') }}</div>
          <div class="text-h6">{{ num(report.inputTokens) }} / {{ num(report.outputTokens) }}</div>
        </div>
        <div class="ca-card q-pa-md">
          <div class="text-caption text-muted">{{ t('adaptation.costs.perThousand') }}</div>
          <div class="text-h6">{{ formatCost(report.costPerThousandWords) }}</div>
          <div v-if="report.inputTokensPerThousand !== null" class="text-caption text-muted">
            {{ t('adaptation.costs.tokensPerThousand') }}: {{ num(report.inputTokensPerThousand) }} /
            {{ num(report.outputTokensPerThousand ?? 0) }}
          </div>
        </div>
        <div class="ca-card q-pa-md">
          <div class="text-caption text-muted">{{ t('adaptation.costs.pending') }}</div>
          <div class="text-h6">{{ num(report.pendingWords) }}</div>
        </div>
        <div class="ca-card q-pa-md">
          <div class="text-caption text-muted">{{ t('adaptation.costs.projected') }}</div>
          <div class="text-h6">{{ formatCost(report.projectedCost) }}</div>
          <div v-if="report.projectedCost === null" class="text-caption text-muted">
            {{ t('adaptation.costs.projectionMissing') }}
          </div>
        </div>
      </div>

      <p v-if="report.models.length" class="text-caption text-muted">
        {{ t('adaptation.costs.models') }}: {{ report.models.join(', ') }}
      </p>

      <q-table flat dense :rows="report.chapters" :columns="columns" row-key="chapterId" :pagination="{ rowsPerPage: 0 }">
        <template #body-cell-chapter="props">
          <q-td :props="props">
            <router-link :to="{ name: 'admin-adaptation', params: { chapterId: props.row.chapterId } }">
              {{ props.row.chapterTitle }}
            </router-link>
          </q-td>
        </template>
        <template #body-cell-adapted="props">
          <q-td :props="props">
            <q-icon
              :name="props.row.adapted ? 'check_circle' : 'radio_button_unchecked'"
              :color="props.row.adapted ? 'positive' : 'grey'"
            />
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
import { useRoute } from 'vue-router'
import { api } from 'boot/axios'
import type { ApiEnvelope } from 'src/types/api'
import { formatCost, type AdaptationCostReport, type ChapterCost } from 'src/types/adaptation'

const { t, locale } = useI18n()
const route = useRoute()
const storyId = computed(() => String(route.params.storyId))
const report = ref<AdaptationCostReport | null>(null)
const loading = ref(true)
const failed = ref(false)

const num = (n: number) => new Intl.NumberFormat(locale.value).format(n)

const columns = computed<QTableColumn<ChapterCost>[]>(() => [
  { name: 'book', label: t('adaptation.col.book'), field: 'bookTitle', align: 'left' },
  { name: 'chapter', label: t('adaptation.col.chapter'), field: 'chapterTitle', align: 'left' },
  { name: 'words', label: t('adaptation.col.words'), field: (c) => num(c.words), align: 'right' },
  { name: 'adapted', label: t('adaptation.col.adapted'), field: 'adapted', align: 'center' },
  {
    name: 'generations',
    label: t('adaptation.col.generations'),
    field: (c) => `${c.succeeded}/${c.generations}`,
    align: 'right',
  },
  { name: 'model', label: t('adaptation.col.model'), field: (c) => c.lastModel ?? '—', align: 'left' },
  {
    name: 'tokens',
    label: t('adaptation.col.tokens'),
    field: (c) => `${num(c.inputTokens)} / ${num(c.outputTokens)}`,
    align: 'right',
  },
  { name: 'cost', label: t('adaptation.col.cost'), field: (c) => formatCost(c.cost), align: 'right' },
])

async function load() {
  loading.value = true
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<AdaptationCostReport>>(
      `/api/admin/stories/${encodeURIComponent(storyId.value)}/adaptation-costs`,
      { params: { locale: 'en' } },
    )
    report.value = data.data
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

watch(storyId, load, { immediate: true })
</script>

<style lang="scss">
.cost-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}
</style>
