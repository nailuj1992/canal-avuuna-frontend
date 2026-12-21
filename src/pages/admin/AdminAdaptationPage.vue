<template>
  <q-page class="ca-page adaptation-page">
    <q-btn flat dense no-caps icon="arrow_back" :label="t('adaptation.backToChapter')" :to="backTo" />

    <div class="row items-center q-my-md q-col-gutter-sm">
      <div class="col-12 col-sm">
        <div class="text-overline text-gold">{{ t('adaptation.title') }}</div>
        <h1 class="text-h5 q-my-none">{{ chapterTitle || '…' }}</h1>
        <div class="q-mt-xs row items-center q-gutter-sm">
          <q-badge
            :color="ADAPTATION_STATUS_COLOR[adaptation?.status ?? 'DRAFT']"
            :label="t(`adaptation.status.${adaptation?.status ?? 'DRAFT'}`)"
          />
          <span v-if="adaptation?.published" class="text-caption text-muted">
            {{
              t('adaptation.publishedAt', { date: adaptation.publishedAt ? formatDateTime(adaptation.publishedAt) : '' })
            }}
            · {{ t('adaptation.version', { n: adaptation.published.number }) }}
          </span>
          <span v-else-if="adaptation" class="text-caption text-muted">{{ t('adaptation.notPublished') }}</span>
        </div>
      </div>
      <div v-if="!loading && !loadFailed" class="col-auto row q-gutter-sm">
        <q-btn
          outline
          no-caps
          color="primary"
          icon="edit_note"
          :label="t('adaptation.newDraft')"
          :loading="busy === 'draft'"
          :disable="!!busy"
          @click="newDraft(null)"
        />
        <q-btn
          v-if="adaptation?.published"
          outline
          no-caps
          color="negative"
          icon="visibility_off"
          :label="t('adaptation.unpublish')"
          :loading="busy === 'unpublish'"
          :disable="!!busy"
          @click="unpublish"
        />
        <q-btn
          v-if="canPublish"
          unelevated
          no-caps
          color="positive"
          icon="public"
          :label="t('adaptation.publish')"
          :loading="busy === 'publish'"
          :disable="!!busy"
          @click="publish"
        />
      </div>
    </div>

    <q-banner v-if="loadFailed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('adaptation.loadError') }}
      <template #action><q-btn flat no-caps :label="t('common.retry')" @click="load()" /></template>
    </q-banner>

    <div v-if="loading" class="column q-gutter-md">
      <q-skeleton type="rect" height="80px" />
      <q-skeleton type="rect" height="420px" />
    </div>

    <template v-else-if="!loadFailed">
      <q-banner v-if="info && !info.configured" rounded class="ca-card q-mb-md" role="status">
        <template #avatar><q-icon name="info" color="warning" /></template>
        {{ t('adaptation.notConfigured') }}
      </q-banner>
      <q-banner v-if="adaptation?.outdated && adaptation.current" rounded class="ca-card q-mb-md" role="status">
        <template #avatar><q-icon name="update" color="orange-9" /></template>
        {{ t('adaptation.outdatedHint', { source: adaptation.current.sourceVersion, current: adaptation.chapterVersion }) }}
      </q-banner>

      <!-- Generacion con IA -->
      <section class="ca-card q-pa-md q-mb-md">
        <div class="row items-center q-col-gutter-sm">
          <div class="col-12 col-md">
            <q-checkbox
              v-model="reuseUnchanged"
              dense
              :label="t('adaptation.reuseUnchanged')"
              :disable="!adaptation?.current"
            />
            <div class="text-caption text-muted q-mt-xs">{{ t('adaptation.requestHint') }}</div>
          </div>
          <div class="col-12 col-md-auto">
            <q-btn
              unelevated
              no-caps
              color="primary"
              icon="auto_awesome"
              :label="adaptation ? t('adaptation.regenerate') : t('adaptation.request')"
              :loading="busy === 'request'"
              :disable="!!busy || !info?.configured || generationActive"
              @click="requestGeneration"
            />
          </div>
        </div>

        <div v-if="generation && generationActive" class="q-mt-md" aria-live="polite">
          <div class="text-caption q-mb-xs">
            {{ t(`adaptation.generationStatus.${generation.status}`) }} ·
            {{
              t('adaptation.progress', {
                done: generation.segmentsDone,
                total: generation.segmentsTotal || '?',
                reused: generation.segmentsReused,
              })
            }}
          </div>
          <q-linear-progress
            :value="generation.segmentsTotal ? generation.segmentsDone / generation.segmentsTotal : 0"
            :indeterminate="!generation.segmentsTotal"
            color="primary"
            rounded
          />
        </div>
        <div v-else-if="generation?.status === 'FAILED'" class="q-mt-md text-negative text-caption" role="alert">
          <q-icon name="error" /> {{ t('adaptation.status.FAILED') }}: {{ generation.errorMessage }}
        </div>
        <div v-if="generation && !generationActive" class="q-mt-sm text-caption text-muted">
          {{ generation.model }} · {{ generation.inputTokens }} / {{ generation.outputTokens }} tokens ·
          {{ formatCost(generation.estimatedCost) }}
          <span v-if="info && !info.pricesConfigured"> ({{ t('adaptation.pricesMissing') }})</span>
        </div>
      </section>

      <!-- Versiones: propuestas pendientes y vigente -->
      <section v-if="adaptation" class="row q-gutter-sm q-mb-md items-center">
        <span class="text-caption text-muted">{{ t('adaptation.pendingTitle') }}:</span>
        <span v-if="adaptation.pending.length === 0" class="text-caption">{{ t('adaptation.noPending') }}</span>
        <q-chip
          v-for="p in adaptation.pending"
          :key="p.id"
          clickable
          :outline="selected?.revision.id !== p.id"
          color="warning"
          text-color="dark"
          icon="rate_review"
          @click="select(p.id)"
        >
          {{ t('adaptation.version', { n: p.number }) }} · {{ t(`adaptation.origin.${p.origin}`) }} ·
          {{ t('adaptation.fromSource', { n: p.sourceVersion }) }}
        </q-chip>
        <q-chip
          v-if="adaptation.current"
          clickable
          :outline="selected?.revision.id !== adaptation.current.id"
          color="primary"
          text-color="white"
          icon="verified"
          @click="select(adaptation.current.id)"
        >
          {{ t('adaptation.current') }} · {{ t('adaptation.version', { n: adaptation.current.number }) }}
        </q-chip>
      </section>

      <div v-if="!adaptation" class="ca-card q-pa-xl text-center text-muted">{{ t('adaptation.none') }}</div>

      <template v-else>
        <q-tabs v-model="tab" dense no-caps align="left" active-color="primary" class="q-mb-sm">
          <q-tab name="review" :label="t('adaptation.tabs.review')" />
          <q-tab name="diffEnglish" :label="t('adaptation.tabs.diffEnglish')" />
          <q-tab name="diffSpanish" :label="t('adaptation.tabs.diffSpanish')" />
          <q-tab name="history" :label="t('adaptation.tabs.history')" />
          <q-tab name="generations" :label="t('adaptation.tabs.generations')" />
        </q-tabs>

        <q-tab-panels v-model="tab" animated keep-alive class="bg-transparent">
          <!-- Revision bilingue: español de referencia, ingles editable -->
          <q-tab-panel name="review" class="q-px-none">
            <div v-if="!selected" class="text-muted">{{ t('adaptation.noPending') }}</div>
            <template v-else>
              <div class="row items-center q-gutter-sm q-mb-md">
                <q-badge
                  :color="selected.revision.status === 'PROPOSED' ? 'warning' : 'grey-7'"
                  :label="t(`adaptation.revisionStatus.${selected.revision.status}`)"
                />
                <span class="text-caption text-muted">
                  {{ t('adaptation.version', { n: selected.revision.number }) }} ·
                  {{ t(`adaptation.origin.${selected.revision.origin}`) }} ·
                  {{ t('adaptation.fromSource', { n: selected.revision.sourceVersion }) }} ·
                  {{ formatDateTime(selected.revision.updatedAt) }}
                </span>
                <span v-if="dirty" class="text-caption text-warning">{{ t('adaptation.unsaved') }}</span>
                <q-space />
                <template v-if="editable">
                  <q-btn
                    outline
                    no-caps
                    color="negative"
                    icon="delete_outline"
                    :label="t('adaptation.discard')"
                    :loading="busy === 'discard'"
                    :disable="!!busy"
                    @click="discard"
                  />
                  <q-btn
                    outline
                    no-caps
                    color="primary"
                    icon="save"
                    :label="t('adaptation.save')"
                    :loading="busy === 'save'"
                    :disable="!!busy || !dirty"
                    @click="saveEdit"
                  />
                  <q-btn
                    unelevated
                    no-caps
                    color="primary"
                    icon="check"
                    :label="t('adaptation.approve')"
                    :loading="busy === 'approve'"
                    :disable="!!busy"
                    @click="approve"
                  />
                </template>
                <q-btn
                  v-else
                  outline
                  no-caps
                  color="primary"
                  icon="content_copy"
                  :label="t('adaptation.draftFrom')"
                  :disable="!!busy"
                  @click="newDraft(selected.revision.id)"
                />
              </div>
              <p v-if="!editable" class="text-caption text-muted">{{ t('adaptation.readOnly') }}</p>

              <div class="bilingual">
                <section class="bilingual__col" lang="es">
                  <div class="text-overline">{{ t('adaptation.sourceLabel') }}</div>
                  <h2 class="bilingual__title">{{ selected.sourceTitle }}</h2>
                  <p class="text-caption text-muted">{{ t('adaptation.readOnlySource') }}</p>
                  <ChapterContent :content="selected.sourceContent" />
                </section>
                <section class="bilingual__col" lang="en">
                  <div class="text-overline">{{ t('adaptation.targetLabel') }}</div>
                  <template v-if="editable">
                    <q-input v-model="form.title" outlined dense :maxlength="150" :label="t('adaptation.col.title')" />
                    <ChapterEditor v-model="form.content" class="q-mt-sm" />
                  </template>
                  <template v-else>
                    <h2 class="bilingual__title">{{ selected.revision.title }}</h2>
                    <ChapterContent :content="selected.content" />
                  </template>
                </section>
              </div>
            </template>
          </q-tab-panel>

          <!-- Mismo idioma: vigente frente a la seleccionada -->
          <q-tab-panel name="diffEnglish" class="q-px-none">
            <p class="text-caption text-muted">{{ t('adaptation.diffEnglishHint') }}</p>
            <div v-if="!selected || !currentRevision" class="text-muted">{{ t('adaptation.diffEnglishNone') }}</div>
            <DocumentDiff
              v-else
              :before="{ doc: currentRevision.content, title: currentRevision.revision.title }"
              :after="{ doc: editable ? form.content : selected.content, title: editable ? form.title : selected.revision.title }"
              :before-label="`${t('adaptation.current')} · ${t('adaptation.version', { n: currentRevision.revision.number })}`"
              :after-label="t('adaptation.version', { n: selected.revision.number })"
            />
          </q-tab-panel>

          <!-- Mismo idioma: el original del que deriva la vigente (o la seleccionada) frente al actual -->
          <q-tab-panel name="diffSpanish" class="q-px-none">
            <p class="text-caption text-muted">{{ t('adaptation.diffSpanishHint') }}</p>
            <div v-if="!spanishBase || !source || spanishBase.version === source.version" class="text-muted">
              {{ t('adaptation.diffSpanishNone') }}
            </div>
            <DocumentDiff
              v-else
              :before="{ doc: spanishBase.content, title: spanishBase.title }"
              :after="{ doc: source.content, title: source.title }"
              :before-label="`v${spanishBase.version}`"
              :after-label="`v${source.version}`"
            />
          </q-tab-panel>

          <q-tab-panel name="history" class="q-px-none">
            <q-table
              flat
              dense
              :rows="history"
              :columns="historyColumns"
              row-key="id"
              :pagination="{ rowsPerPage: 20 }"
              :no-data-label="t('adaptation.historyEmpty')"
            >
              <template #body-cell-status="props">
                <q-td :props="props">
                  {{ t(`adaptation.revisionStatus.${props.row.status}`) }}
                  <q-icon v-if="props.row.id === adaptation.current?.id" name="verified" color="primary" />
                  <q-icon v-if="props.row.id === adaptation.published?.id" name="public" color="positive" />
                </q-td>
              </template>
              <template #body-cell-actions="props">
                <q-td :props="props">
                  <q-btn flat dense no-caps color="primary" :label="t('adaptation.view')" @click="select(props.row.id)" />
                </q-td>
              </template>
            </q-table>
          </q-tab-panel>

          <q-tab-panel name="generations" class="q-px-none">
            <q-table
              flat
              dense
              :rows="generations"
              :columns="generationColumns"
              row-key="id"
              :pagination="{ rowsPerPage: 20 }"
              :no-data-label="t('adaptation.generationsEmpty')"
            />
          </q-tab-panel>
        </q-tab-panels>
      </template>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import type { QTableColumn } from 'quasar'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import type { JSONContent } from '@tiptap/core'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminChapter } from 'src/types/story'
import {
  ADAPTATION_STATUS_COLOR,
  formatCost,
  type Adaptation,
  type AdaptationServiceInfo,
  type AdaptationSource,
  type Generation,
  type Revision,
  type RevisionSummary,
} from 'src/types/adaptation'
import { formatDateTime } from 'components/videos/format'
import ChapterContent from 'components/stories/ChapterContent.vue'
import ChapterEditor from 'components/stories/ChapterEditor.vue'
import DocumentDiff from 'components/diff/DocumentDiff.vue'

const LOCALE = 'en'
const POLL_MS = 2000

const { t } = useI18n()
const $q = useQuasar()
const route = useRoute()

const chapterId = computed(() => String(route.params.chapterId))
const backTo = computed(() => ({ name: 'admin-chapter', params: { chapterId: chapterId.value } }))

const loading = ref(true)
const loadFailed = ref(false)
const busy = ref<string | null>(null)
const info = ref<AdaptationServiceInfo | null>(null)
const chapterTitle = ref('')
const adaptation = ref<Adaptation | null>(null)
const source = ref<AdaptationSource | null>(null)
const selected = ref<Revision | null>(null)
const currentRevision = ref<Revision | null>(null)
const history = ref<RevisionSummary[]>([])
const generations = ref<Generation[]>([])
const generation = ref<Generation | null>(null)
const reuseUnchanged = ref(true)
const tab = ref('review')
const form = reactive<{ title: string; content: JSONContent }>({ title: '', content: { type: 'doc', content: [] } })
const savedSnapshot = ref('')
let pollTimer: ReturnType<typeof setTimeout> | null = null

const snapshot = () => JSON.stringify([form.title, form.content])
const editable = computed(() => selected.value?.revision.status === 'PROPOSED')
const dirty = computed(() => editable.value && snapshot() !== savedSnapshot.value)
const generationActive = computed(() => generation.value?.status === 'QUEUED' || generation.value?.status === 'RUNNING')
const canPublish = computed(() => {
  const a = adaptation.value
  return !!a?.current && a.current.id !== a.published?.id
})
/** El español del que deriva la vigente (o, sin vigente, la seleccionada): para ver que cambio en el original. */
const spanishBase = computed(() => {
  const base = currentRevision.value ?? selected.value
  return base ? { version: base.revision.sourceVersion, title: base.sourceTitle, content: base.sourceContent } : null
})

const historyColumns = computed<QTableColumn<RevisionSummary>[]>(() => [
  { name: 'number', label: t('adaptation.col.number'), field: 'number', align: 'left' },
  { name: 'title', label: t('adaptation.col.title'), field: 'title', align: 'left' },
  { name: 'status', label: t('adaptation.col.status'), field: 'status', align: 'left' },
  { name: 'origin', label: t('adaptation.col.origin'), field: (r) => t(`adaptation.origin.${r.origin}`), align: 'left' },
  { name: 'source', label: t('adaptation.col.source'), field: (r) => `v${r.sourceVersion}`, align: 'left' },
  { name: 'words', label: t('adaptation.col.words'), field: 'wordCount', align: 'right' },
  { name: 'date', label: t('adaptation.col.date'), field: (r) => formatDateTime(r.updatedAt), align: 'left' },
  { name: 'actions', label: '', field: 'id', align: 'right' },
])

const generationColumns = computed<QTableColumn<Generation>[]>(() => [
  { name: 'date', label: t('adaptation.col.date'), field: (g) => formatDateTime(g.createdAt), align: 'left' },
  {
    name: 'status',
    label: t('adaptation.col.status'),
    field: (g) => t(`adaptation.generationStatus.${g.status}`),
    align: 'left',
  },
  { name: 'source', label: t('adaptation.col.source'), field: (g) => `v${g.sourceVersion}`, align: 'left' },
  { name: 'model', label: t('adaptation.col.model'), field: 'model', align: 'left' },
  { name: 'words', label: t('adaptation.col.words'), field: 'sourceWords', align: 'right' },
  {
    name: 'reused',
    label: t('adaptation.col.reused'),
    field: (g) => `${g.segmentsReused}/${g.segmentsTotal}`,
    align: 'right',
  },
  { name: 'tokens', label: t('adaptation.col.tokens'), field: (g) => `${g.inputTokens} / ${g.outputTokens}`, align: 'right' },
  { name: 'cost', label: t('adaptation.col.cost'), field: (g) => formatCost(g.estimatedCost), align: 'right' },
  { name: 'attempts', label: t('adaptation.col.attempts'), field: 'attempts', align: 'right' },
  { name: 'error', label: t('adaptation.col.error'), field: (g) => g.errorMessage ?? '', align: 'left' },
])

const enc = encodeURIComponent

async function getData<T>(url: string): Promise<T> {
  const { data } = await api.get<ApiEnvelope<T>>(url)
  return data.data
}

function setSelected(revision: Revision | null) {
  selected.value = revision
  form.title = revision?.revision.title ?? ''
  form.content = revision?.content ?? { type: 'doc', content: [] }
  savedSnapshot.value = snapshot()
}

/** Recarga todo; mantiene la version seleccionada si sigue existiendo (o elige la primera pendiente / la vigente). */
async function load(keepSelection = true) {
  loading.value = adaptation.value === null
  loadFailed.value = false
  try {
    const [serviceInfo, chapter, list] = await Promise.all([
      getData<AdaptationServiceInfo>('/api/admin/adaptations/settings'),
      getData<AdminChapter>(`/api/admin/chapters/${enc(chapterId.value)}`),
      getData<Adaptation[]>(`/api/admin/chapters/${enc(chapterId.value)}/adaptations`),
    ])
    info.value = serviceInfo
    chapterTitle.value = chapter.title
    const a = list.find((x) => x.locale === LOCALE) ?? null
    adaptation.value = a
    generation.value = a?.lastGeneration ?? null
    if (!a) {
      source.value = null
      setSelected(null)
      return
    }
    const id = enc(a.id)
    const [src, revisions, gens, current] = await Promise.all([
      getData<AdaptationSource>(`/api/admin/adaptations/${id}/source`),
      getData<RevisionSummary[]>(`/api/admin/adaptations/${id}/revisions`),
      getData<Generation[]>(`/api/admin/adaptations/${id}/generations`),
      a.current ? getData<Revision>(`/api/admin/adaptation-revisions/${enc(a.current.id)}`) : Promise.resolve(null),
    ])
    source.value = src
    history.value = revisions
    generations.value = gens
    currentRevision.value = current
    const keep = keepSelection && selected.value && revisions.some((r) => r.id === selected.value!.revision.id)
    const target = keep ? selected.value!.revision.id : (a.pending[0]?.id ?? a.current?.id ?? null)
    if (!target) setSelected(null)
    else if (!keep || !dirty.value) await select(target, true)
    if (generationActive.value) schedulePoll()
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}

async function select(revisionId: string, force = false) {
  if (!force && dirty.value && !(await confirm(t('stories.admin.leaveTitle'), t('stories.admin.leaveText')))) return
  setSelected(await getData<Revision>(`/api/admin/adaptation-revisions/${enc(revisionId)}`))
  if (!force) tab.value = 'review'
}

function schedulePoll() {
  if (pollTimer) clearTimeout(pollTimer)
  pollTimer = setTimeout(() => void poll(), POLL_MS)
}

async function poll() {
  pollTimer = null
  const g = generation.value
  if (!g) return
  try {
    generation.value = await getData<Generation>(`/api/admin/adaptation-generations/${enc(g.id)}`)
  } catch {
    // red caida: se reintenta en el siguiente ciclo
  }
  if (generationActive.value) {
    schedulePoll()
    return
  }
  await load()
  const done = generation.value
  if (done?.status === 'SUCCEEDED' && done.revisionId && !dirty.value) await select(done.revisionId, true)
}

function confirm(title: string, message: string, color = 'primary'): Promise<boolean> {
  return new Promise((resolve) => {
    $q.dialog({
      title,
      message,
      cancel: { flat: true, noCaps: true, label: t('common.cancel') },
      ok: { unelevated: true, noCaps: true, color, label: t('adaptation.confirm') },
      persistent: true,
    })
      .onOk(() => resolve(true))
      .onCancel(() => resolve(false))
  })
}

/** Ejecuta una accion; ante un conflicto (409) recarga para ver el estado actual. */
async function run(name: string, action: () => Promise<void>, success?: string) {
  busy.value = name
  try {
    await action()
    if (success) $q.notify({ type: 'positive', message: success, timeout: 2000 })
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error), timeout: 8000 })
    const status = (error as { response?: { status?: number } }).response?.status
    if (status === 409) await load()
  } finally {
    busy.value = null
  }
}

async function requestGeneration() {
  await run(
    'request',
    async () => {
      const url = adaptation.value
        ? `/api/admin/adaptations/${enc(adaptation.value.id)}/generations`
        : `/api/admin/chapters/${enc(chapterId.value)}/adaptations`
      const body = adaptation.value
        ? { reuseUnchanged: reuseUnchanged.value }
        : { locale: LOCALE, reuseUnchanged: reuseUnchanged.value }
      const { data } = await api.post<ApiEnvelope<Generation>>(url, body)
      generation.value = data.data
      if (!adaptation.value) await load()
      schedulePoll()
    },
    t('adaptation.requested'),
  )
}

async function newDraft(baseRevisionId: string | null) {
  if (dirty.value && !(await confirm(t('stories.admin.leaveTitle'), t('stories.admin.leaveText')))) return
  await run(
    'draft',
    async () => {
      const { data } = adaptation.value
        ? await api.post<ApiEnvelope<Revision>>(`/api/admin/adaptations/${enc(adaptation.value.id)}/revisions`, {
            baseRevisionId,
          })
        : await api.post<ApiEnvelope<Revision>>(`/api/admin/chapters/${enc(chapterId.value)}/adaptation-drafts`, {
            locale: LOCALE,
          })
      setSelected(data.data)
      tab.value = 'review'
      await load()
    },
    t('adaptation.draftCreated'),
  )
}

async function saveEdit(): Promise<boolean> {
  const s = selected.value
  if (!s) return false
  let ok = false
  await run(
    'save',
    async () => {
      const { data } = await api.put<ApiEnvelope<Revision>>(`/api/admin/adaptation-revisions/${enc(s.revision.id)}`, {
        title: form.title.trim(),
        content: form.content,
        editVersion: s.revision.editVersion,
      })
      setSelected(data.data)
      ok = true
    },
    t('adaptation.saved'),
  )
  return ok
}

async function approve() {
  if (!adaptation.value || !selected.value) return
  if (!(await confirm(t('adaptation.approve'), t('adaptation.approveConfirm')))) return
  // Se aprueba lo guardado: si hay cambios, primero se guardan.
  if (dirty.value && !(await saveEdit())) return
  const s = selected.value
  await run(
    'approve',
    async () => {
      await api.post(`/api/admin/adaptation-revisions/${enc(s.revision.id)}/approve`, {
        editVersion: s.revision.editVersion,
        lockVersion: adaptation.value!.lockVersion,
      })
      await load(false)
      await select(s.revision.id, true)
    },
    t('adaptation.approved'),
  )
}

async function discard() {
  const s = selected.value
  if (!s || !(await confirm(t('adaptation.discard'), t('adaptation.discardConfirm'), 'negative'))) return
  await run(
    'discard',
    async () => {
      await api.post(`/api/admin/adaptation-revisions/${enc(s.revision.id)}/discard`, {
        editVersion: s.revision.editVersion,
      })
      savedSnapshot.value = snapshot()
      await load(false)
    },
    t('adaptation.discarded'),
  )
}

async function publish() {
  const a = adaptation.value
  if (!a) return
  const message = t('adaptation.publishConfirm') + (a.outdated ? ` ${t('adaptation.publishOutdated')}` : '')
  if (!(await confirm(t('adaptation.publish'), message, 'positive'))) return
  await run(
    'publish',
    async () => {
      await api.post(`/api/admin/adaptations/${enc(a.id)}/publish`, { lockVersion: a.lockVersion })
      await load()
    },
    t('adaptation.publishedOk'),
  )
}

async function unpublish() {
  const a = adaptation.value
  if (!a || !(await confirm(t('adaptation.unpublish'), t('adaptation.unpublishConfirm'), 'negative'))) return
  await run(
    'unpublish',
    async () => {
      await api.post(`/api/admin/adaptations/${enc(a.id)}/unpublish`, { lockVersion: a.lockVersion })
      await load()
    },
    t('adaptation.unpublishedOk'),
  )
}

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value) event.preventDefault()
}

onBeforeRouteLeave(() => (dirty.value ? confirm(t('stories.admin.leaveTitle'), t('stories.admin.leaveText')) : true))

window.addEventListener('beforeunload', onBeforeUnload)
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
  if (pollTimer) clearTimeout(pollTimer)
})

watch(chapterId, () => void load(false), { immediate: true })
</script>

<style lang="scss">
.adaptation-page {
  max-width: 1400px;
}

.bilingual {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;

  &__col {
    min-width: 0;
  }

  &__col + &__col {
    border-left: 1px solid var(--ca-border);
    padding-left: 24px;
  }

  &__title {
    font-size: 1.4rem;
    margin: 4px 0 8px;
  }

  @media (max-width: 1023px) {
    grid-template-columns: 1fr;

    &__col + &__col {
      border-left: none;
      padding-left: 0;
      border-top: 1px solid var(--ca-border);
      padding-top: 16px;
    }
  }
}
</style>
