<template>
  <div class="sync-report">
    <p v-if="report.storyCreated">{{ t('sync.report.storyCreated') }}</p>
    <div class="text-caption text-muted q-mb-sm">
      {{ t('sync.report.source', { name: session.fileName, date: formatDateTime(report.appliedAt) }) }}
    </div>
    <div class="row q-col-gutter-sm q-mb-md">
      <div v-for="r in tiles" :key="r.key" class="col-6 col-sm-4 col-md-3">
        <div class="sync-tile">
          <div class="text-h6">{{ r.value }}</div>
          <div class="text-caption">{{ r.label }}</div>
        </div>
      </div>
    </div>

    <div class="row q-gutter-sm q-mb-md">
      <q-btn outline no-caps color="primary" icon="download" :label="t('sync.report.csv')" @click="downloadCsv" />
      <q-btn
        v-if="canMark"
        outline
        no-caps
        color="primary"
        icon="bookmark_add"
        :label="t('sync.markers.action')"
        :loading="marking"
        @click="markers"
      >
        <q-tooltip max-width="320px">{{ t('sync.markers.hint') }}</q-tooltip>
      </q-btn>
      <slot name="actions" />
    </div>
    <input
      ref="picker"
      type="file"
      accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      class="hidden"
      :aria-label="t('sync.markers.action')"
      @change="picked"
    />

    <q-list v-if="report.lines.length" bordered separator dense class="rounded-borders">
      <q-item v-for="line in report.lines" :key="line.itemKey + line.action">
        <q-item-section side>
          <q-badge outline color="primary">{{ actionLabel(line.action) }}</q-badge>
        </q-item-section>
        <q-item-section>
          <q-item-label :class="{ 'text-weight-medium': line.kind === 'BOOK' }">
            {{ line.kind === 'BOOK' ? t('sync.report.book', { title: line.title }) : line.title }}
          </q-item-label>
        </q-item-section>
        <q-item-section v-if="line.moved" side>
          <q-badge outline color="info">{{ t('sync.report.moved') }}</q-badge>
        </q-item-section>
      </q-item>
    </q-list>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import { formatDateTime } from 'components/videos/format'
import { extractInWorker, fileSha256 } from 'src/sync/extract'
import { addMarkers, type MarkerResult, type MarkerTarget } from 'src/sync/docx-markers'
import { EXTRACTOR_VERSIONS, ExtractError } from 'src/sync/manuscript'
import { download, reportCsv, reportFileName } from 'src/sync/report-csv'
import type { ApiEnvelope } from 'src/types/api'
import type { ManuscriptLimits, SyncReport, SyncSessionInfo } from 'src/types/sync'

const props = defineProps<{
  report: SyncReport
  session: SyncSessionInfo
  /** El archivo sincronizado, si sigue en la pagina (si no, se pide al poner los marcadores). */
  file?: File | null
}>()

const { t, te } = useI18n()
const $q = useQuasar()
const picker = ref<HTMLInputElement | null>(null)
const marking = ref(false)

const tiles = computed(() => {
  const r = props.report
  const keys = [
    'chaptersCreated',
    'chaptersUpdated',
    'chaptersMoved',
    'booksCreated',
    'booksRenamed',
    'booksMoved',
    'unchanged',
    'excluded',
    'absent',
    'imagesUploaded',
  ] as const
  return keys
    .filter((key) => (key !== 'chaptersMoved' && key !== 'booksMoved') || (r[key] ?? 0) > 0)
    .map((key) => ({ key, value: r[key] ?? 0, label: t(`sync.report.${key}`) }))
})

const actionLabel = (action: string) =>
  te(`sync.report.action.${action}`) ? t(`sync.report.action.${action}`) : action

function downloadCsv() {
  const csv = reportCsv(props.report, props.session, {
    summary: Object.fromEntries(
      [
        'file',
        'format',
        'sha256',
        'appliedAt',
        'chaptersCreated',
        'chaptersUpdated',
        'chaptersMoved',
        'booksCreated',
        'booksRenamed',
        'booksMoved',
        'unchanged',
        'excluded',
        'absent',
        'imagesUploaded',
      ].map((key) => [key, t(`sync.report.csvSummary.${key}`)]),
    ),
    columns: [
      t('sync.report.csvColumns.kind'),
      t('sync.report.csvColumns.title'),
      t('sync.report.csvColumns.action'),
      t('sync.report.csvColumns.moved'),
      t('sync.report.csvColumns.id'),
    ],
    kind: (kind) => t(`sync.report.csvKind.${kind}`),
    action: actionLabel,
    yes: t('sync.report.csvYes'),
  })
  download(csv, reportFileName(props.session, props.report), 'text/csv;charset=utf-8')
}

// ------------------------------------------------------------------------------------------------ marcadores

/** Los capitulos del sitio con el parrafo de su titulo en el documento. */
const targets = computed<MarkerTarget[]>(() =>
  props.report.lines
    .filter(
      (l) =>
        l.kind === 'CHAPTER' &&
        l.targetId &&
        l.headingSeq !== null &&
        l.headingSeq !== undefined &&
        ['CREATED', 'UPDATED', 'UNCHANGED'].includes(l.action),
    )
    .map((l) => ({ seq: l.headingSeq as number, chapterId: l.targetId as string, title: l.title ?? '' })),
)

const canMark = computed(() => props.session.format === 'DOCX' && targets.value.length > 0)

function markers() {
  if (props.file) void mark(props.file)
  else picker.value?.click()
}

function picked(event: Event) {
  const input = event.target as HTMLInputElement
  const chosen = input.files?.[0]
  input.value = ''
  if (chosen) void mark(chosen)
}

function skipText(skip: MarkerResult['skipped'][number]) {
  const reason = t(`sync.markers.reason.${skip.reason}`)
  return `«${skip.title}» (${reason})`
}

function errorText(error: unknown) {
  if (!(error instanceof ExtractError)) return apiErrorMessage(error)
  const key = `sync.extract.errors.${error.code}`
  return te(key) ? t(key) : t('sync.extract.errors.UNEXPECTED')
}

async function mark(file: File) {
  marking.value = true
  try {
    if (props.session.extractorVersion && props.session.extractorVersion !== EXTRACTOR_VERSIONS.DOCX) {
      $q.notify({ type: 'warning', message: t('sync.markers.oldVersion') })
      return
    }
    if (props.session.fileSha256 && (await fileSha256(file)) !== props.session.fileSha256) {
      $q.notify({ type: 'negative', message: t('sync.markers.otherFile', { name: props.session.fileName }) })
      return
    }
    const { data: limits } = await api.get<ApiEnvelope<ManuscriptLimits>>('/api/admin/sync/limits')
    const controller = new AbortController()
    const extracted = await extractInWorker(file, limits.data, () => undefined, controller.signal)
    const result = addMarkers(
      new Uint8Array(await file.arrayBuffer()),
      extracted.blocks,
      extracted.paragraphs ?? [],
      targets.value,
    )
    if (result.added > 0) {
      const name = file.name.replace(/\.docx$/i, '') + t('sync.markers.suffix') + '.docx'
      download(
        result.data as Uint8Array<ArrayBuffer>,
        name,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      )
    }
    $q.dialog({
      title: t('sync.markers.doneTitle'),
      message: [
        result.added > 0 ? t('sync.markers.added', { n: result.added }) : t('sync.markers.none'),
        result.kept > 0 ? t('sync.markers.kept', { n: result.kept }) : '',
        result.skipped.length > 0
          ? t('sync.markers.skipped', {
              list: result.skipped.map(skipText).join(', '),
            })
          : '',
      ]
        .filter(Boolean)
        .join(' '),
      ok: { flat: true, noCaps: true, label: t('sync.compare.close') },
    })
  } catch (error) {
    const message = errorText(error)
    $q.notify({ type: 'negative', message })
  } finally {
    marking.value = false
  }
}
</script>

<style lang="scss">
.sync-tile {
  border: 1px solid rgba(127, 127, 127, 0.25);
  border-radius: 8px;
  padding: 8px 12px;
  text-align: center;

  &--new {
    border-color: var(--q-positive);
  }

  &--modified {
    border-color: var(--q-info);
  }

  &--absent {
    border-color: var(--q-warning);
  }

  &--conflict {
    border-color: var(--q-negative);
    color: var(--q-negative);
  }
}
</style>
