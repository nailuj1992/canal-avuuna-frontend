<template>
  <q-page class="ca-page sync-page">
    <q-btn
      flat
      dense
      no-caps
      icon="arrow_back"
      :label="storyId ? t('sync.back') : t('sync.backAll')"
      :to="storyId ? { name: 'admin-story', params: { storyId } } : { name: 'admin-stories' }"
    />
    <div class="q-my-md">
      <div v-if="storyTitle" class="text-overline text-gold">{{ storyTitle }}</div>
      <div class="row items-center q-gutter-sm">
        <h1 class="text-h5 q-my-none col">{{ storyId ? t('sync.title') : t('sync.titleNew') }}</h1>
        <q-btn
          v-if="storyId"
          flat
          dense
          no-caps
          icon="history"
          :label="t('sync.report.history')"
          :to="{ name: 'admin-sync-history', params: { storyId } }"
        />
      </div>
      <p class="text-muted q-mb-none">{{ t('sync.subtitle') }}</p>
    </div>

    <q-banner rounded class="sync-safety q-mb-md">
      <template #avatar><q-icon name="shield" color="positive" /></template>
      {{ t('sync.safety') }}
    </q-banner>

    <q-stepper v-model="step" flat bordered animated class="ca-card" :contracted="$q.screen.lt.sm">
      <!-- 1. Documento -->
      <q-step name="file" :title="t('sync.steps.file')" icon="description" :done="stepIndex > 0">
        <q-banner v-if="pending" rounded class="bg-amber-1 text-dark q-mb-md" role="status">
          <div class="text-weight-bold">{{ t('sync.resume.title') }}</div>
          {{
            pending.status === 'ANALYZED'
              ? t('sync.resume.analyzed', { name: pending.fileName })
              : t('sync.resume.uploading', { name: pending.fileName })
          }}
          <template #action>
            <q-btn
              v-if="pending.status === 'ANALYZED'"
              flat
              no-caps
              color="primary"
              :label="t('sync.resume.continue')"
              @click="resumeAnalyzed"
            />
            <q-btn flat no-caps color="negative" :label="t('sync.resume.discard')" @click="discardPending" />
          </template>
        </q-banner>

        <q-input
          v-if="!storyId"
          v-model="newTitle"
          outlined
          :label="t('sync.file.storyTitle')"
          maxlength="200"
          class="q-mb-md"
        />
        <q-file
          v-model="file"
          outlined
          accept=".docx,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf"
          :label="t('sync.file.label')"
          :hint="t('sync.file.hint')"
          :error="!!fileError"
          :error-message="fileError ?? undefined"
          clearable
        >
          <template #prepend><q-icon name="upload_file" /></template>
        </q-file>
        <q-banner v-if="startError" rounded class="bg-negative text-white q-mt-md" role="alert">
          {{ startError }}
        </q-banner>
        <q-stepper-navigation>
          <q-btn
            unelevated
            no-caps
            color="primary"
            icon="play_arrow"
            :label="t('sync.file.start')"
            :disable="!file || !!fileError || !limits || (!storyId && !newTitle.trim())"
            @click="start"
          />
        </q-stepper-navigation>
      </q-step>

      <!-- 2. Lectura, subida y analisis -->
      <q-step name="upload" :title="t('sync.steps.upload')" icon="sync" :done="stepIndex > 1">
        <div class="q-py-md" role="status" aria-live="polite">
          <div class="q-mb-sm">{{ progressText }}</div>
          <q-linear-progress
            :value="progressValue ?? 0"
            :indeterminate="progressValue === null"
            rounded
            size="10px"
            color="primary"
          />
        </div>
        <q-stepper-navigation>
          <q-btn flat no-caps color="negative" :label="t('sync.progress.cancel')" @click="cancelUpload" />
        </q-stepper-navigation>
      </q-step>

      <!-- 3. Revision -->
      <q-step name="review" :title="t('sync.steps.review')" icon="fact_check" :done="stepIndex > 2">
        <template v-if="analysis && session">
          <q-banner v-if="stale" rounded class="bg-negative text-white q-mb-md" role="alert">
            <div class="text-weight-bold">{{ t('sync.stale.title') }}</div>
            {{ t('sync.stale.text') }}
            <template #action>
              <q-btn flat no-caps :label="t('sync.stale.action')" :loading="busy" @click="reanalyze" />
            </template>
          </q-banner>

          <div class="row q-col-gutter-sm q-mb-md">
            <div v-for="s in summaryTiles" :key="s.key" class="col-6 col-sm-4 col-md-2">
              <div class="sync-tile" :class="s.class">
                <div class="text-h6">{{ s.value }}</div>
                <div class="text-caption">{{ s.label }}</div>
              </div>
            </div>
          </div>

          <div v-if="extractWarnings.length || generalNotices.length" class="q-mb-md">
            <div v-if="extractWarnings.length" class="text-caption text-muted">{{ t('sync.extract.warnings') }}</div>
            <div v-for="w in extractWarnings" :key="w" class="text-caption text-warning">
              <q-icon name="warning" class="q-mr-xs" />{{ w }}
            </div>
            <div v-for="(n, i) in generalNotices" :key="i" :class="['text-caption', noticeClass(n.level)]">
              <q-icon :name="n.level === 'ERROR' ? 'error' : n.level === 'WARNING' ? 'warning' : 'info'" class="q-mr-xs" />
              {{ noticeText(n.code) }}
            </div>
          </div>

          <SyncReorderCard
            v-if="analysis.reorder?.length"
            :changes="analysis.reorder"
            :accepted="!!session.applyDocumentOrder"
            :disabled="busy"
            @update:accepted="setOrder"
          />

          <q-card v-if="analysis.outline.doubtful.length || overrides.size" flat bordered class="q-mb-md">
            <q-card-section>
              <div class="text-subtitle1 text-weight-bold">{{ t('sync.review.doubtful') }}</div>
              <p class="text-muted q-mb-sm">{{ t('sync.review.doubtfulText') }}</p>
              <div v-for="h in doubtful" :key="h.seq" class="row items-center no-wrap">
                <q-checkbox
                  :model-value="overrides.has(h.seq)"
                  :label="t('sync.review.asChapter')"
                  dense
                  @update:model-value="(v: boolean) => toggleOverride(h.seq, v)"
                />
                <span class="q-ml-md ellipsis">«{{ h.text }}»</span>
                <span v-if="te(`sync.reasons.${h.reason}`)" class="q-ml-sm text-caption text-muted">
                  ({{ t(`sync.reasons.${h.reason}`) }})
                </span>
              </div>
              <q-btn
                class="q-mt-sm"
                outline
                no-caps
                color="primary"
                icon="refresh"
                :label="t('sync.review.reanalyze')"
                :loading="busy"
                @click="reanalyze"
              />
            </q-card-section>
          </q-card>

          <div class="sync-groups">
            <q-list
              v-for="(group, gi) in groups"
              :key="group.book?.key ?? `orphans-${gi}`"
              bordered
              separator
              class="rounded-borders q-mb-md"
            >
              <SyncItemRow
                v-if="group.book"
                :item="group.book"
                :label="bookLabel(group.book)"
                :disabled="busy"
                @decide="(d) => decide(group.book!.key, d)"
              />
              <q-item v-else>
                <q-item-section class="text-muted">{{ t('sync.review.noBook') }}</q-item-section>
              </q-item>
              <SyncItemRow
                v-for="chapter in group.chapters"
                :key="chapter.key"
                :item="chapter"
                :disabled="busy"
                @decide="(d) => decide(chapter.key, d)"
                @compare="compare(chapter)"
              />
            </q-list>
          </div>

          <div class="text-caption text-muted q-mt-md">
            {{ t('sync.review.expires', { date: formatDateTime(session.expiresAt) }) }}
          </div>
          <q-stepper-navigation class="row items-center q-gutter-sm">
            <q-btn
              unelevated
              no-caps
              color="primary"
              icon="done_all"
              :label="t('sync.review.apply')"
              :disable="!applicable || busy || stale"
              :loading="applying"
              @click="confirmApply"
            />
            <q-btn flat no-caps color="negative" :label="t('sync.review.cancel')" :disable="busy" @click="confirmCancel" />
            <div v-if="!applicable" class="text-caption text-muted">
              {{ applyHint }}
            </div>
          </q-stepper-navigation>
        </template>
      </q-step>

      <!-- 4. Resultado -->
      <q-step name="report" :title="t('sync.steps.report')" icon="task_alt">
        <template v-if="report && session">
          <div class="text-h6 q-mb-sm">{{ t('sync.report.title') }}</div>
          <SyncReportView :report="report" :session="session" :file="file">
            <template #actions>
              <q-btn
                unelevated
                no-caps
                color="primary"
                icon="menu_book"
                :label="t('sync.report.open')"
                :to="{ name: 'admin-story', params: { storyId: report.storyId } }"
              />
              <q-btn
                flat
                no-caps
                color="primary"
                icon="history"
                :label="t('sync.report.history')"
                :to="{ name: 'admin-sync-history', params: { storyId: report.storyId } }"
              />
            </template>
          </SyncReportView>
        </template>
      </q-step>
    </q-stepper>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import { formatDateTime } from 'components/videos/format'
import SyncItemRow from 'components/sync/SyncItemRow.vue'
import SyncCompareDialog from 'components/sync/SyncCompareDialog.vue'
import SyncReorderCard from 'components/sync/SyncReorderCard.vue'
import SyncReportView from 'components/sync/SyncReportView.vue'
import { extractInWorker, extractPdfFile, fileFormat, fileSha256 } from 'src/sync/extract'
import {
  ARCHIVE_LIMITS,
  EXTRACTOR_VERSIONS,
  ExtractError,
  type ExtractProgress,
  type ManuscriptFormat,
} from 'src/sync/manuscript'
import { uploadManuscript, type UploadProgress } from 'src/sync/upload'
import { applyCounts, blockers, canApply, groupByBook, reorderCounts, sameReorder } from 'src/sync/review'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminStory } from 'src/types/story'
import type {
  ManuscriptLimits,
  NoticeLevel,
  SyncAnalysis,
  SyncDecision,
  SyncItem,
  SyncReport,
  SyncSessionInfo,
  SyncView,
} from 'src/types/sync'

type Step = 'file' | 'upload' | 'review' | 'report'
const STEPS: Step[] = ['file', 'upload', 'review', 'report']

const { t, te } = useI18n()
const $q = useQuasar()
const route = useRoute()
const router = useRouter()

const storyId = computed(() => (route.params.storyId as string | undefined) ?? null)
const storyTitle = ref<string | null>(null)
const step = ref<Step>('file')
const stepIndex = computed(() => STEPS.indexOf(step.value))

const limits = ref<ManuscriptLimits | null>(null)
const file = ref<File | null>(null)
const newTitle = ref('')
const startError = ref<string | null>(null)
const session = ref<SyncSessionInfo | null>(null)
const analysis = ref<SyncAnalysis | null>(null)
const report = ref<SyncReport | null>(null)
const pending = ref<SyncSessionInfo | null>(null)
const busy = ref(false)
const applying = ref(false)
const stale = ref(false)
const overrides = ref(new Map<number, 'CHAPTER'>())
const extractWarnings = ref<string[]>([])
/** Imagenes del documento en el navegador (huella -> blob:), para verlas en la comparacion antes de subirlas. */
const localImages = new Map<string, string>()
let controller: AbortController | null = null

// ---------------------------------------------------------------------------------------------- recuperacion

/** La sesion en curso se recuerda en la pestaña para retomarla (subida cortada o revision a medias). */
interface Stored {
  id: string
  fileSha256: string
}
const storageKey = computed(() => `canal-avuuna.sync.${storyId.value ?? 'new'}`)

function stored(): Stored | null {
  try {
    const raw = sessionStorage.getItem(storageKey.value)
    return raw ? (JSON.parse(raw) as Stored) : null
  } catch {
    return null
  }
}

function remember(value: Stored | null) {
  try {
    if (value) sessionStorage.setItem(storageKey.value, JSON.stringify(value))
    else sessionStorage.removeItem(storageKey.value)
  } catch {
    // Sin almacenamiento (modo privado): solo se pierde poder retomar.
  }
}

async function loadPending() {
  const saved = stored()
  if (!saved) return
  try {
    const { data } = await api.get<ApiEnvelope<SyncView>>(`/api/admin/sync/sessions/${saved.id}`)
    const s = data.data.session
    if (s.status === 'UPLOADING' || s.status === 'ANALYZED') pending.value = s
    else remember(null)
  } catch {
    remember(null)
  }
}

async function resumeAnalyzed() {
  if (!pending.value) return
  await loadView(pending.value.id)
  pending.value = null
  step.value = 'review'
}

function discardPending() {
  const s = pending.value
  if (!s) return
  pending.value = null
  remember(null)
  void api.delete(`/api/admin/sync/sessions/${s.id}`).catch(() => undefined)
}

// ---------------------------------------------------------------------------------------------- inicio

const fileError = computed(() => {
  if (!file.value) return null
  if (!/\.(docx|pdf)$/i.test(file.value.name)) return t('sync.file.notSupported')
  if (file.value.size > ARCHIVE_LIMITS.maxFileBytes) {
    return t('sync.file.tooLarge', { mb: Math.round(ARCHIVE_LIMITS.maxFileBytes / 1024 / 1024) })
  }
  return null
})

const progressText = ref('')
const progressValue = ref<number | null>(null)

let readingFormat: ManuscriptFormat = 'DOCX'

function onExtract(p: ExtractProgress) {
  progressText.value =
    readingFormat === 'PDF' && p.phase === 'document'
      ? t('sync.progress.pages', { done: p.done, total: p.total })
      : t(`sync.progress.${p.phase}`)
  progressValue.value = p.total > 0 ? p.done / p.total : null
}

function onUpload(p: UploadProgress) {
  progressText.value = t(p.phase === 'images' ? 'sync.progress.uploadImages' : 'sync.progress.uploadBlocks', {
    done: p.done,
    total: p.total,
  })
  progressValue.value = p.total > 0 ? p.done / p.total : 1
}

function errorText(error: unknown) {
  if (error instanceof ExtractError) {
    const key = `sync.extract.errors.${error.code}`
    return te(key) ? t(key) : t('sync.extract.errors.UNEXPECTED')
  }
  return apiErrorMessage(error)
}

async function start() {
  const chosen = file.value
  if (!chosen || !limits.value) return
  startError.value = null
  step.value = 'upload'
  controller = new AbortController()
  const signal = controller.signal
  let created: string | null = null
  try {
    progressText.value = t('sync.progress.unzip')
    progressValue.value = null
    const format = await fileFormat(chosen)
    if (!format) throw new ExtractError('NOT_SUPPORTED')
    readingFormat = format
    const sha = await fileSha256(chosen)
    const result =
      format === 'PDF'
        ? await extractPdfFile(chosen, limits.value, onExtract, signal)
        : await extractInWorker(chosen, limits.value, onExtract, signal)
    clearLocalImages()
    for (const image of result.images) {
      localImages.set(
        image.sha256,
        URL.createObjectURL(new Blob([image.data as Uint8Array<ArrayBuffer>], { type: image.contentType })),
      )
    }
    extractWarnings.value = Object.entries(result.warnings).map(([code, n]) =>
      te(`sync.extract.warn.${code}`) ? t(`sync.extract.warn.${code}`, { n }) : code,
    )

    // Retoma la sesion cortada si es el mismo archivo; si es otro, la descarta.
    const saved = stored()
    let current: SyncSessionInfo | null = null
    if (pending.value && saved && pending.value.id === saved.id) {
      if (saved.fileSha256 === sha && pending.value.status === 'UPLOADING') current = pending.value
      else await api.delete(`/api/admin/sync/sessions/${pending.value.id}`).catch(() => undefined)
      pending.value = null
    }
    if (!current) {
      const { data } = await api.post<ApiEnvelope<SyncSessionInfo>>(
        '/api/admin/sync/sessions',
        {
          storyId: storyId.value,
          newStoryTitle: storyId.value ? null : newTitle.value.trim(),
          fileName: chosen.name.slice(-200),
          format,
          fileSize: chosen.size,
          fileSha256: sha,
          extractorVersion: EXTRACTOR_VERSIONS[format],
        },
        { signal },
      )
      current = data.data
      created = current.id
    }
    remember({ id: current.id, fileSha256: sha })
    session.value = current
    await uploadManuscript(api, current, result.blocks, result.images, limits.value, onUpload, signal)

    progressText.value = t('sync.progress.analyze')
    progressValue.value = null
    await api.post(`/api/admin/sync/sessions/${current.id}/analyze`, { overrides: [] }, { signal })
    overrides.value = new Map()
    await loadView(current.id)
    step.value = 'review'
  } catch (error) {
    if (signal.aborted) return
    startError.value = errorText(error)
    // Una sesion recien creada que fallo validando no se puede retomar: se descarta.
    const status = (error as { response?: { status?: number } }).response?.status
    if (created && status !== undefined && status >= 400 && status < 500) {
      remember(null)
      void api.delete(`/api/admin/sync/sessions/${created}`).catch(() => undefined)
    }
    step.value = 'file'
    void loadPending()
  } finally {
    controller = null
  }
}

function cancelUpload() {
  controller?.abort()
  controller = null
  const id = session.value?.id
  session.value = null
  remember(null)
  if (id) void api.delete(`/api/admin/sync/sessions/${id}`).catch(() => undefined)
  step.value = 'file'
}

// ---------------------------------------------------------------------------------------------- revision

async function loadView(id: string) {
  const { data } = await api.get<ApiEnvelope<SyncView>>(`/api/admin/sync/sessions/${id}`)
  session.value = data.data.session
  analysis.value = data.data.analysis
  report.value = data.data.report
  stale.value = false
}

const groups = computed(() => (analysis.value ? groupByBook(analysis.value.items) : []))
const blocked = computed(() => {
  if (!analysis.value) return false
  const b = blockers(analysis.value)
  return b.conflicts > 0 || b.errors > 0 || b.structure
})
const applicable = computed(
  () => !!analysis.value && canApply(analysis.value, !!session.value?.applyDocumentOrder),
)
const doubtful = computed(() => analysis.value?.outline.doubtful ?? [])

/** Por que no se puede aplicar todavia. */
const applyHint = computed(() => {
  if (blocked.value) return t('sync.review.applyDisabled')
  if (analysis.value?.reorder?.length) return t('sync.review.onlyOrder')
  return t('sync.review.nothing')
})

const sections = computed(() => new Map((analysis.value?.outline.sections ?? []).map((s) => [s.key, s])))

function bookLabel(item: SyncItem) {
  const section = sections.value.get(item.key)
  if (!section) return null
  return t(`sync.kind.${section.kind}`, { n: section.number ?? '' })
}

const generalNotices = computed(() => {
  // El analisis repite los avisos del esquema: uno por codigo basta.
  const seen = new Set<string>()
  return [...(analysis.value?.outline.notices ?? []), ...(analysis.value?.notices ?? [])].filter((n) => {
    if (n.code === 'ORDER_DIFFERS' || seen.has(n.code)) return false
    seen.add(n.code)
    return true
  })
})

const summaryTiles = computed(() => {
  const s = analysis.value?.summary
  if (!s) return []
  return [
    { key: 'chapters', value: s.chapters, label: t('sync.summary.chapters'), class: '' },
    { key: 'NEW', value: s.created, label: t('sync.summary.NEW'), class: 'sync-tile--new' },
    { key: 'MODIFIED', value: s.modified, label: t('sync.summary.MODIFIED'), class: 'sync-tile--modified' },
    { key: 'UNCHANGED', value: s.unchanged, label: t('sync.summary.UNCHANGED'), class: '' },
    { key: 'ABSENT', value: s.absent, label: t('sync.summary.ABSENT'), class: s.absent ? 'sync-tile--absent' : '' },
    {
      key: 'CONFLICT',
      value: s.conflicts,
      label: t('sync.summary.CONFLICT'),
      class: s.conflicts ? 'sync-tile--conflict' : '',
    },
  ]
})

function noticeText(code: string) {
  return te(`sync.notices.${code}`) ? t(`sync.notices.${code}`) : code
}

const noticeClass = (level: NoticeLevel) =>
  level === 'ERROR' ? 'text-negative' : level === 'WARNING' ? 'text-warning' : 'text-muted'

async function decide(itemKey: string, decision: Omit<SyncDecision, 'itemKey'>) {
  if (!session.value) return
  busy.value = true
  try {
    const before = analysis.value?.reorder
    const { data } = await api.patch<ApiEnvelope<SyncAnalysis>>(
      `/api/admin/sync/sessions/${session.value.id}/decisions`,
      { decisions: [{ itemKey, ...decision }] },
    )
    analysis.value = data.data
    // Si cambio el orden propuesto, el back descarta la aceptacion: el administrador acepta lo que ve.
    if (session.value && !sameReorder(before, data.data.reorder)) session.value.applyDocumentOrder = false
  } catch (error) {
    handleReviewError(error)
  } finally {
    busy.value = false
  }
}

/** Acepta o rechaza el orden del documento (por defecto rechazado). */
async function setOrder(accept: boolean) {
  if (!session.value) return
  busy.value = true
  try {
    const { data } = await api.patch<ApiEnvelope<SyncAnalysis>>(
      `/api/admin/sync/sessions/${session.value.id}/decisions`,
      { applyDocumentOrder: accept },
    )
    analysis.value = data.data
    session.value.applyDocumentOrder = accept && (data.data.reorder?.length ?? 0) > 0
  } catch (error) {
    handleReviewError(error)
  } finally {
    busy.value = false
  }
}

function toggleOverride(seq: number, on: boolean) {
  const next = new Map(overrides.value)
  if (on) next.set(seq, 'CHAPTER')
  else next.delete(seq)
  overrides.value = next
}

async function reanalyze() {
  if (!session.value) return
  busy.value = true
  try {
    const list = [...overrides.value].map(([seq, role]) => ({ seq, role }))
    await api.post(`/api/admin/sync/sessions/${session.value.id}/analyze`, { overrides: list })
    await loadView(session.value.id)
  } catch (error) {
    handleReviewError(error)
  } finally {
    busy.value = false
  }
}

function handleReviewError(error: unknown) {
  const code = (error as { response?: { data?: { code?: string } } }).response?.data?.code
  if (code === 'SYN-0419') stale.value = true
  else $q.notify({ type: 'negative', message: apiErrorMessage(error) })
}

function compare(item: SyncItem) {
  if (!session.value) return
  $q.dialog({
    component: SyncCompareDialog,
    componentProps: { sessionId: session.value.id, item, localImages },
  })
}

function confirmText(counts: { created: number; updated: number }, order: { books: number; chapters: number } | null) {
  if (!order) return t('sync.confirm.text', counts)
  if (counts.created === 0 && counts.updated === 0) return t('sync.confirm.onlyReorder', order)
  return `${t('sync.confirm.text', counts)} ${t('sync.confirm.reorder', order)}`
}

function confirmApply() {
  if (!analysis.value) return
  const counts = applyCounts(analysis.value)
  const order = session.value?.applyDocumentOrder ? reorderCounts(analysis.value.reorder) : null
  $q.dialog({
    title: t('sync.confirm.title'),
    message: confirmText(counts, order),
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { unelevated: true, noCaps: true, color: 'primary', label: t('sync.confirm.ok') },
    persistent: true,
  }).onOk(() => void apply())
}

async function apply() {
  if (!session.value) return
  applying.value = true
  busy.value = true
  try {
    const { data } = await api.post<ApiEnvelope<SyncReport>>(`/api/admin/sync/sessions/${session.value.id}/apply`)
    report.value = data.data
    remember(null)
    step.value = 'report'
  } catch (error) {
    handleReviewError(error)
  } finally {
    applying.value = false
    busy.value = false
  }
}

function confirmCancel() {
  $q.dialog({
    title: t('sync.review.cancelTitle'),
    message: t('sync.review.cancelText'),
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { unelevated: true, noCaps: true, color: 'negative', label: t('sync.review.cancel') },
    persistent: true,
  }).onOk(async () => {
    const id = session.value?.id
    remember(null)
    if (id) await api.delete(`/api/admin/sync/sessions/${id}`).catch(() => undefined)
    await router.push(storyId.value ? { name: 'admin-story', params: { storyId: storyId.value } } : { name: 'admin-stories' })
  })
}

// ---------------------------------------------------------------------------------------------- ciclo de vida

function clearLocalImages() {
  localImages.forEach((url) => URL.revokeObjectURL(url))
  localImages.clear()
}

async function loadStoryTitle() {
  storyTitle.value = null
  if (!storyId.value) return
  try {
    const { data } = await api.get<ApiEnvelope<AdminStory[]>>('/api/admin/stories')
    storyTitle.value = data.data.find((s) => s.id === storyId.value)?.title ?? null
  } catch {
    // Solo es el encabezado.
  }
}

onMounted(async () => {
  void loadStoryTitle()
  try {
    const { data } = await api.get<ApiEnvelope<ManuscriptLimits>>('/api/admin/sync/limits')
    limits.value = data.data
  } catch (error) {
    startError.value = apiErrorMessage(error)
  }
  await loadPending()
})

watch(file, () => (startError.value = null))

onBeforeUnmount(() => {
  // La subida se corta, pero la sesion queda guardada para retomarla.
  controller?.abort()
  clearLocalImages()
})
</script>

<style lang="scss">
/* .sync-tile esta en SyncReportView (la comparten la revision, el informe y el historial). */
@media (max-width: 599px) {
  .sync-page .q-stepper__step-inner {
    padding: 12px 8px;
  }
}

.sync-groups > .q-list {
  max-width: 100%;
}

.sync-safety {
  border: 1px solid rgba(76, 175, 80, 0.4);
}
</style>
