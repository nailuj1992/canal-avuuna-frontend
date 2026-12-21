<template>
  <section class="document-diff" :aria-label="t('diff.label')">
    <div class="row items-center q-gutter-sm q-mb-sm document-diff__toolbar">
      <div class="col row items-center q-gutter-xs" role="status">
        <q-chip v-if="!changed" dense square color="grey-7" text-color="white" icon="check">
          {{ t('diff.noChanges') }}
        </q-chip>
        <template v-else>
          <q-chip v-if="diff.stats.added" dense square class="diff-chip diff-chip--added">
            {{ t('diff.statAdded', { n: diff.stats.added }) }}
          </q-chip>
          <q-chip v-if="diff.stats.removed" dense square class="diff-chip diff-chip--removed">
            {{ t('diff.statRemoved', { n: diff.stats.removed }) }}
          </q-chip>
          <q-chip v-if="diff.stats.modified" dense square class="diff-chip diff-chip--modified">
            {{ t('diff.statModified', { n: diff.stats.modified }) }}
          </q-chip>
          <span class="text-caption text-muted q-ml-sm">
            {{ t('diff.statWords', { added: diff.stats.wordsAdded, removed: diff.stats.wordsRemoved }) }}
            <template v-if="diff.stats.formatChanges"> · {{ t('diff.statFormat', { n: diff.stats.formatChanges }) }}</template>
            <template v-if="diff.stats.headingChanges"> · {{ t('diff.statHeadings', { n: diff.stats.headingChanges }) }}</template>
            <template v-if="diff.stats.imageChanges"> · {{ t('diff.statImages', { n: diff.stats.imageChanges }) }}</template>
          </span>
        </template>
      </div>
      <q-btn-toggle
        v-model="mode"
        dense
        no-caps
        unelevated
        toggle-color="primary"
        :options="[
          { label: t('diff.unified'), value: 'unified', icon: 'view_stream' },
          { label: t('diff.split'), value: 'split', icon: 'vertical_split', disable: narrow },
        ]"
        :aria-label="t('diff.mode')"
      />
      <q-toggle v-model="showAll" dense :label="t('diff.showAll')" />
    </div>

    <q-banner v-if="diff.approximate" dense rounded class="bg-warning text-dark q-mb-sm">
      {{ t('diff.approximate') }}
    </q-banner>

    <div v-if="diff.title" class="document-diff__title q-mb-sm">
      <div class="diff-row diff-row--removed">
        <span class="diff-gutter">−</span>
        <span class="diff-content"><strong>{{ t('diff.title') }}:</strong> {{ diff.title.old }}</span>
      </div>
      <div class="diff-row diff-row--added">
        <span class="diff-gutter">+</span>
        <span class="diff-content"><strong>{{ t('diff.title') }}:</strong> {{ diff.title.new }}</span>
      </div>
    </div>

    <!-- Unificada: una columna; un bloque modificado se ve como − (viejo) y + (nuevo), como en GitHub. -->
    <div v-if="effectiveMode === 'unified'" class="document-diff__body" role="table">
      <template v-for="(row, i) in rows" :key="i">
        <div v-if="row.kind === 'fold'" class="diff-fold" role="row">
          <q-btn flat dense no-caps size="sm" icon="unfold_more" :label="t('diff.expand', { n: row.lines.length })"
            @click="expanded.add(row.id)" />
        </div>
        <template v-else-if="row.line.type === 'modified'">
          <div class="diff-row diff-row--removed" role="row">
            <span class="diff-num">{{ row.line.oldNo }}</span><span class="diff-num" />
            <span class="diff-gutter" aria-hidden="true">−</span>
            <DiffBlockView class="diff-content" :block="row.line.old!" :segments="row.line.oldSegments" :image-src="imageSrc" />
          </div>
          <div class="diff-row diff-row--added" role="row">
            <span class="diff-num" /><span class="diff-num">{{ row.line.newNo }}</span>
            <span class="diff-gutter" aria-hidden="true">+</span>
            <DiffBlockView class="diff-content" :block="row.line.new!" :segments="row.line.newSegments" :image-src="imageSrc" />
            <span v-if="extraChanges(row.line).length" class="diff-tags">
              <q-badge v-for="c in extraChanges(row.line)" :key="c" outline color="info" :label="t(`diff.change.${c}`)" />
            </span>
          </div>
        </template>
        <div v-else class="diff-row" :class="`diff-row--${row.line.type}`" role="row">
          <span class="diff-num">{{ row.line.oldNo }}</span><span class="diff-num">{{ row.line.newNo }}</span>
          <span class="diff-gutter" aria-hidden="true">{{ sign(row.line.type) }}</span>
          <DiffBlockView class="diff-content" :block="(row.line.new ?? row.line.old)!" :image-src="imageSrc" />
        </div>
      </template>
    </div>

    <!-- Dividida: antes a la izquierda, despues a la derecha, alineados por bloque. -->
    <div v-else class="document-diff__body document-diff__split" role="table">
      <div class="diff-split-head diff-cell--left text-overline">{{ beforeLabel ?? t('diff.before') }}</div>
      <div class="diff-split-head text-overline">{{ afterLabel ?? t('diff.after') }}</div>
      <template v-for="(row, i) in rows" :key="i">
        <div v-if="row.kind === 'fold'" class="diff-fold diff-fold--split" role="row">
          <q-btn flat dense no-caps size="sm" icon="unfold_more" :label="t('diff.expand', { n: row.lines.length })"
            @click="expanded.add(row.id)" />
        </div>
        <template v-else>
          <div class="diff-row diff-cell--left" :class="leftClass(row.line.type)" role="cell">
            <template v-if="row.line.old">
              <span class="diff-num">{{ row.line.oldNo }}</span>
              <span class="diff-gutter" aria-hidden="true">{{ row.line.type === 'context' ? '' : '−' }}</span>
              <DiffBlockView class="diff-content" :block="row.line.old" :segments="row.line.oldSegments" :image-src="imageSrc" />
            </template>
          </div>
          <div class="diff-row" :class="rightClass(row.line.type)" role="cell">
            <template v-if="row.line.new">
              <span class="diff-num">{{ row.line.newNo }}</span>
              <span class="diff-gutter" aria-hidden="true">{{ row.line.type === 'context' ? '' : '+' }}</span>
              <DiffBlockView class="diff-content" :block="row.line.new" :segments="row.line.newSegments" :image-src="imageSrc" />
            </template>
          </div>
        </template>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import DiffBlockView from './DiffBlockView.vue'
import {
  diffDocuments,
  foldContext,
  hasChanges,
  type BlockChange,
  type DiffInput,
  type DiffLine,
  type DiffLineType,
  type DiffRow,
} from 'src/diff/tiptap-diff'

/**
 * Diferencias entre dos versiones de un documento del MISMO idioma, al estilo de GitHub (unificada o dividida). Solo
 * muestra: no acepta ni rechaza fragmentos. Para español frente a ingles se usa la vista bilingue, no esta.
 */
const props = withDefaults(
  defineProps<{
    before: DiffInput | null
    after: DiffInput
    beforeLabel?: string | undefined
    afterLabel?: string | undefined
    /** Bloques sin cambios visibles alrededor de cada cambio. */
    context?: number
    /** Traduce la fuente de una imagen (p. ej. a la copia local aun no subida). */
    imageSrc?: ((src: string) => string) | undefined
  }>(),
  { context: 2, beforeLabel: undefined, afterLabel: undefined, imageSrc: undefined },
)
const { t } = useI18n()
const $q = useQuasar()

const MODE_KEY = 'ca-diff-mode'
const narrow = computed(() => $q.screen.lt.md)
const mode = ref<'unified' | 'split'>(readMode())
const effectiveMode = computed(() => (narrow.value ? 'unified' : mode.value))
const showAll = ref(false)
const expanded = reactive(new Set<number>())

watch(mode, (value) => {
  try {
    localStorage.setItem(MODE_KEY, value)
  } catch {
    // sin almacenamiento: la preferencia dura lo que la pagina
  }
})

function readMode(): 'unified' | 'split' {
  try {
    return localStorage.getItem(MODE_KEY) === 'unified' ? 'unified' : 'split'
  } catch {
    return 'split'
  }
}

const diff = computed(() => diffDocuments(props.before, props.after))
const changed = computed(() => hasChanges(diff.value))
watch(diff, () => expanded.clear())

/** Filas a pintar: los plegados abiertos (o todos, con "ver todo") se sustituyen por sus lineas. */
const rows = computed<DiffRow[]>(() => {
  if (showAll.value) return diff.value.lines.map((line) => ({ kind: 'line' as const, line }))
  return foldContext(diff.value.lines, props.context).flatMap((row) =>
    row.kind === 'fold' && expanded.has(row.id)
      ? row.lines.map((line) => ({ kind: 'line' as const, line }))
      : [row],
  )
})

const sign = (type: DiffLineType) => (type === 'added' ? '+' : type === 'removed' ? '−' : '')
const extraChanges = (line: DiffLine): BlockChange[] => (line.changes ?? []).filter((c) => c !== 'text')
const leftClass = (type: DiffLineType) =>
  type === 'added' ? 'diff-row--empty' : type === 'context' ? 'diff-row--context' : 'diff-row--removed'
const rightClass = (type: DiffLineType) =>
  type === 'removed' ? 'diff-row--empty' : type === 'context' ? 'diff-row--context' : 'diff-row--added'
</script>

<style lang="scss">
.document-diff {
  --diff-added-bg: rgba(46, 160, 67, 0.12);
  --diff-added-strong: rgba(46, 160, 67, 0.35);
  --diff-removed-bg: rgba(248, 81, 73, 0.12);
  --diff-removed-strong: rgba(248, 81, 73, 0.35);
  --diff-format: rgba(210, 153, 34, 0.35);
  --diff-border: rgba(128, 128, 128, 0.25);
}

.document-diff__body {
  border: 1px solid var(--diff-border);
  border-radius: 6px;
  overflow: hidden;
  font-size: 0.95rem;
}

.document-diff__split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);

  > .diff-cell--left {
    border-right: 1px solid var(--diff-border);
  }
}

.diff-split-head {
  padding: 4px 12px;
  border-bottom: 1px solid var(--diff-border);
}

.diff-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 2px 8px;
  min-width: 0;
}

.diff-row--added {
  background: var(--diff-added-bg);
}

.diff-row--removed {
  background: var(--diff-removed-bg);
}

.diff-row--empty {
  background: repeating-linear-gradient(135deg, transparent 0 6px, rgba(128, 128, 128, 0.06) 6px 12px);
}

.diff-num {
  flex: 0 0 2.5em;
  text-align: right;
  opacity: 0.5;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  user-select: none;
  padding-top: 0.2em;
}

.diff-gutter {
  flex: 0 0 1em;
  font-weight: 700;
  user-select: none;
}

.diff-row--added .diff-gutter {
  color: #2ea043;
}

.diff-row--removed .diff-gutter {
  color: #f85149;
}

.diff-content {
  flex: 1 1 auto;
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.diff-tags {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.diff-fold {
  padding: 2px 8px;
  border-top: 1px dashed var(--diff-border);
  border-bottom: 1px dashed var(--diff-border);
  opacity: 0.8;
}

.diff-fold--split {
  grid-column: 1 / span 2;
}

.diff-seg--insert {
  background: var(--diff-added-strong);
  border-radius: 2px;
}

.diff-seg--delete {
  background: var(--diff-removed-strong);
  border-radius: 2px;
  text-decoration: line-through;
  text-decoration-color: rgba(248, 81, 73, 0.7);
}

.diff-seg--format {
  background: var(--diff-format);
  border-radius: 2px;
}

.diff-mark--bold {
  font-weight: 700;
}

.diff-mark--italic {
  font-style: italic;
}

.diff-mark--underline {
  text-decoration: underline;
}

.diff-mark--strike {
  text-decoration: line-through;
}

.diff-block--heading {
  font-weight: 600;
}

.diff-block--h2 {
  font-size: 1.15em;
}

.diff-block__container {
  margin-right: 4px;
  font-size: 0.8em;
}

.diff-block__image {
  margin: 4px 0;

  img {
    max-width: min(240px, 100%);
    max-height: 160px;
    display: block;
    border-radius: 4px;
  }
}

.diff-block__rule {
  letter-spacing: 0.4em;
  opacity: 0.7;
}

.diff-chip--added {
  background: var(--diff-added-strong);
}

.diff-chip--removed {
  background: var(--diff-removed-strong);
}

.diff-chip--modified {
  background: var(--diff-format);
}
</style>
