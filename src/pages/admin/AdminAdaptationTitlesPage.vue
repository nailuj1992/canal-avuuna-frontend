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
      <h1 class="text-h5 q-my-none">{{ t('adaptation.titles.title') }}</h1>
      <p class="text-muted q-mt-sm q-mb-none">{{ t('adaptation.titles.intro') }}</p>
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('adaptation.titles.loadError') }}
      <template #action><q-btn flat no-caps :label="t('common.retry')" @click="load()" /></template>
    </q-banner>

    <div v-if="loading" class="column q-gutter-md">
      <q-skeleton v-for="n in 3" :key="n" type="rect" height="160px" />
    </div>

    <div v-else class="column q-gutter-md">
      <section v-for="item in items" :key="item.entityId" class="ca-card q-pa-md" :aria-label="item.source?.title">
        <div class="row items-center q-gutter-sm">
          <div class="text-overline text-gold">{{ kindLabel(item) }}</div>
          <q-badge v-if="item.published" color="positive" :label="t('adaptation.titles.published')" />
          <q-badge v-else outline color="grey-7" :label="t('adaptation.titles.notPublished')" />
          <q-badge v-if="item.proposal" color="primary" :label="t('adaptation.titles.pendingReview')" />
        </div>

        <div class="titles-grid q-mt-sm">
          <!-- Original: nunca se modifica desde aqui -->
          <div lang="es">
            <div class="text-caption text-muted">{{ t('adaptation.titles.original') }}</div>
            <div class="text-subtitle1">{{ item.source?.title }}</div>
            <div v-if="item.source?.description" class="text-body2 text-muted pre-line">
              {{ item.source.description }}
            </div>
          </div>

          <div lang="en">
            <div class="text-caption text-muted">
              {{ t('adaptation.titles.publishedEnglish') }}
              <template v-if="item.publishedAt"> · {{ formatDateTime(item.publishedAt) }}</template>
            </div>
            <template v-if="item.published">
              <div class="text-subtitle1">{{ item.published.title }}</div>
              <div v-if="item.published.description" class="text-body2 text-muted pre-line">
                {{ item.published.description }}
              </div>
              <div v-if="item.publishedOutdated" class="text-caption text-orange-9 q-mt-xs">
                <q-icon name="update" /> {{ t('adaptation.titles.publishedOutdated') }}
              </div>
            </template>
            <div v-else class="text-body2 text-muted">{{ t('adaptation.titles.fallbackHint') }}</div>
          </div>
        </div>

        <q-separator class="q-my-md" />

        <!-- Propuesta en revision: de la IA o escrita a mano. Solo se publica con «Publicar». -->
        <div class="text-caption text-muted q-mb-xs">
          {{ t('adaptation.titles.proposal') }}
          <template v-if="item.proposal && item.proposalOrigin">
            · {{ t(`adaptation.titles.origin.${item.proposalOrigin}`) }}
            <template v-if="item.proposedAt"> · {{ formatDateTime(item.proposedAt) }}</template>
          </template>
        </div>
        <div v-if="item.proposalOutdated" class="text-caption text-orange-9 q-mb-xs">
          <q-icon name="update" /> {{ t('adaptation.titles.proposalOutdated') }}
        </div>
        <div class="column q-gutter-sm" lang="en">
          <q-input
            v-model="forms[item.entityId]!.title"
            outlined
            dense
            maxlength="150"
            counter
            :label="t('adaptation.titles.englishTitle')"
            :disable="busy !== null"
          />
          <q-input
            v-if="item.source?.description"
            v-model="forms[item.entityId]!.description"
            outlined
            dense
            autogrow
            maxlength="1000"
            counter
            :label="t('adaptation.titles.englishDescription')"
            :disable="busy !== null"
          />
        </div>

        <div class="row q-gutter-sm q-mt-sm">
          <q-btn
            unelevated
            no-caps
            color="primary"
            icon="auto_awesome"
            :label="t('adaptation.titles.generate')"
            :loading="busy === `${item.entityId}:generate`"
            :disable="(busy !== null && busy !== `${item.entityId}:generate`) || !aiConfigured"
            @click="generate(item)"
          >
            <q-tooltip v-if="!aiConfigured">{{ t('adaptation.titles.aiMissing') }}</q-tooltip>
          </q-btn>
          <q-btn
            outline
            no-caps
            color="primary"
            icon="save"
            :label="t('adaptation.titles.saveProposal')"
            :loading="busy === `${item.entityId}:save`"
            :disable="(busy !== null && busy !== `${item.entityId}:save`) || !canSave(item)"
            @click="saveProposal(item)"
          />
          <q-btn
            unelevated
            no-caps
            color="positive"
            icon="publish"
            :label="t('adaptation.titles.publish')"
            :loading="busy === `${item.entityId}:publish`"
            :disable="(busy !== null && busy !== `${item.entityId}:publish`) || !item.proposal || dirty(item)"
            @click="publish(item)"
          >
            <q-tooltip v-if="dirty(item)">{{ t('adaptation.titles.saveFirst') }}</q-tooltip>
          </q-btn>
          <q-btn
            v-if="item.proposal"
            flat
            no-caps
            color="negative"
            icon="delete_outline"
            :label="t('adaptation.titles.discard')"
            :disable="busy !== null"
            @click="act(item, 'discard', t('adaptation.titles.discardConfirm'))"
          />
          <q-btn
            v-if="item.published"
            flat
            no-caps
            color="negative"
            icon="unpublished"
            :label="t('adaptation.titles.unpublish')"
            :disable="busy !== null"
            @click="act(item, 'unpublish', t('adaptation.titles.unpublishConfirm'))"
          />
        </div>

        <q-expansion-item
          v-if="item.generations.length"
          dense
          class="q-mt-sm"
          icon="payments"
          :label="t('adaptation.titles.generations', { n: item.generations.length, cost: formatCost(totalCost(item)) })"
        >
          <q-list dense separator>
            <q-item v-for="g in item.generations" :key="g.id">
              <q-item-section>
                <q-item-label>
                  <q-icon
                    :name="g.status === 'SUCCEEDED' ? 'check_circle' : 'error'"
                    :color="g.status === 'SUCCEEDED' ? 'positive' : 'negative'"
                  />
                  {{ formatDateTime(g.createdAt) }} · {{ g.model }} · {{ g.promptVersion }}
                </q-item-label>
                <q-item-label caption>
                  {{ t('adaptation.col.tokens') }}: {{ num(g.inputTokens) }} / {{ num(g.outputTokens) }} ·
                  {{ t('adaptation.col.cost') }}: {{ formatCost(g.estimatedCost) }}
                  <template v-if="g.errorMessage"> · {{ g.errorMessage }}</template>
                </q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </q-expansion-item>
      </section>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { api } from 'boot/axios'
import type { ApiEnvelope } from 'src/types/api'
import { formatCost, type AdaptationServiceInfo, type TitleAdaptation } from 'src/types/adaptation'
import { formatDateTime } from 'components/videos/format'
import { apiErrorMessage } from 'src/composables/apiError'

/** Idioma de destino (el unico admitido por ahora). */
const LOCALE = 'en'

const { t, locale } = useI18n()
const $q = useQuasar()
const route = useRoute()
const storyId = computed(() => String(route.params.storyId))
const items = ref<TitleAdaptation[]>([])
const forms = reactive<Record<string, { title: string; description: string }>>({})
const loading = ref(true)
const failed = ref(false)
const busy = ref<string | null>(null)
const aiConfigured = ref(true)

const num = (n: number) => new Intl.NumberFormat(locale.value).format(n)
const totalCost = (item: TitleAdaptation) => item.generations.reduce((sum, g) => sum + g.estimatedCost, 0)
const kindLabel = (item: TitleAdaptation) =>
  item.kind === 'STORY' ? t('adaptation.titles.story') : t(`stories.kind.${item.bookKind ?? 'BOOK'}`)

/** El formulario parte de la propuesta (o de lo publicado, para corregirlo). */
function resetForm(item: TitleAdaptation) {
  const base = item.proposal ?? item.published
  forms[item.entityId] = { title: base?.title ?? '', description: base?.description ?? '' }
}

/** Hay cambios en el formulario que aun no son la propuesta guardada. */
function dirty(item: TitleAdaptation) {
  const form = forms[item.entityId]
  if (!form || !item.proposal) return false
  return form.title.trim() !== item.proposal.title || (form.description.trim() || null) !== item.proposal.description
}

function canSave(item: TitleAdaptation) {
  const form = forms[item.entityId]
  return !!form && form.title.trim() !== '' && (!item.proposal || dirty(item))
}

async function load(keepForms = false) {
  if (!keepForms) loading.value = true
  failed.value = false
  try {
    const [titles, settings] = await Promise.all([
      api.get<ApiEnvelope<TitleAdaptation[]>>(
        `/api/admin/stories/${encodeURIComponent(storyId.value)}/title-adaptations`,
        { params: { locale: LOCALE } },
      ),
      api.get<ApiEnvelope<AdaptationServiceInfo>>('/api/admin/adaptations/settings'),
    ])
    items.value = titles.data.data
    aiConfigured.value = settings.data.data.configured
    items.value.forEach((item) => {
      if (!keepForms || !forms[item.entityId] || !dirty(item)) resetForm(item)
    })
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

const path = (item: TitleAdaptation, action: string) =>
  `/api/admin/title-adaptations/${item.kind.toLowerCase()}/${encodeURIComponent(item.entityId)}/${LOCALE}/${action}`

async function run(item: TitleAdaptation, action: string, request: () => Promise<unknown>, ok: string) {
  busy.value = `${item.entityId}:${action}`
  try {
    await request()
    $q.notify({ type: 'positive', message: ok })
    await load(true)
    const updated = items.value.find((i) => i.entityId === item.entityId)
    if (updated) resetForm(updated)
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error), timeout: 8000 })
    // 409: otro administrador la cambio; se recarga para ver la version actual
    await load(true)
  } finally {
    busy.value = null
  }
}

function generate(item: TitleAdaptation) {
  void run(item, 'generate', () => api.post(path(item, 'generate')), t('adaptation.titles.generatedOk'))
}

function saveProposal(item: TitleAdaptation) {
  const form = forms[item.entityId]!
  void run(
    item,
    'save',
    () =>
      api.put(path(item, 'proposal'), {
        title: form.title.trim(),
        description: form.description.trim() || null,
        lockVersion: item.lockVersion,
      }),
    t('adaptation.titles.savedOk'),
  )
}

function publish(item: TitleAdaptation) {
  void run(
    item,
    'publish',
    () => api.post(path(item, 'publish'), { lockVersion: item.lockVersion }),
    t('adaptation.titles.publishedOk'),
  )
}

function act(item: TitleAdaptation, action: 'discard' | 'unpublish', message: string) {
  $q.dialog({
    title: t(`adaptation.titles.${action}`),
    message,
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { unelevated: true, noCaps: true, color: 'negative', label: t('adaptation.confirm') },
  }).onOk(() => {
    void run(
      item,
      action,
      () => api.post(path(item, action), { lockVersion: item.lockVersion }),
      action === 'discard' ? t('adaptation.titles.discardedOk') : t('adaptation.titles.unpublishedOk'),
    )
  })
}

watch(storyId, () => load(), { immediate: true })
</script>

<style lang="scss">
.titles-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 16px;
}

.pre-line {
  white-space: pre-line;
}
</style>
