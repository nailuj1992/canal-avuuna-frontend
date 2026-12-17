<template>
  <q-item :class="['sync-item', { 'sync-item--book': item.kind === 'BOOK', 'sync-item--off': dimmed }]">
    <q-item-section v-if="!compact" avatar top>
      <q-badge :color="STATUS_COLOR[item.status]" class="sync-item__status">
        <q-icon :name="STATUS_ICON[item.status]" size="14px" class="q-mr-xs" />
        {{ t(`sync.status.${item.status}`) }}
      </q-badge>
    </q-item-section>

    <q-item-section class="sync-item__main">
      <q-item-label v-if="compact">
        <q-badge :color="STATUS_COLOR[item.status]">
          <q-icon :name="STATUS_ICON[item.status]" size="14px" class="q-mr-xs" />
          {{ t(`sync.status.${item.status}`) }}
        </q-badge>
      </q-item-label>
      <q-item-label v-if="label" overline class="text-gold">{{ label }}</q-item-label>
      <q-item-label :class="item.kind === 'BOOK' ? 'text-subtitle1 text-weight-bold' : 'text-weight-medium'">
        {{ item.title ?? item.targetTitle }}
      </q-item-label>
      <q-item-label v-if="details.length" caption>
        <span v-for="(d, i) in details" :key="i" class="q-mr-md">{{ d }}</span>
      </q-item-label>
      <q-item-label v-if="item.targetId && item.publication && item.kind === 'CHAPTER'" caption>
        <ChapterStatusBadge :status="item.publication as ChapterStatus" :publish-at="null" />
      </q-item-label>
      <q-item-label v-for="(notice, i) in visibleNotices" :key="i" caption :class="noticeClass(notice)">
        <q-icon :name="noticeIcon(notice)" size="14px" class="q-mr-xs" />{{ noticeText(notice) }}
      </q-item-label>

      <div v-if="showChoice" class="q-mt-sm sync-item__choice">
        <q-select
          :model-value="choice"
          :options="choices"
          :label="t('sync.review.matchTitle')"
          emit-value
          map-options
          dense
          outlined
          options-dense
          :disable="disabled"
          @update:model-value="choose"
        />
      </div>
      <q-toggle
        v-if="canUpdateSlug"
        :model-value="item.updateSlug"
        :label="t('sync.review.updateSlug')"
        dense
        class="q-mt-sm"
        :disable="disabled"
        @update:model-value="(v: boolean) => emit('decide', { updateSlug: v })"
      />
    </q-item-section>

    <q-item-section :side="!compact" top :class="{ 'sync-item__actions': compact }">
      <div class="row no-wrap items-center q-gutter-xs">
        <q-btn
          v-if="item.kind === 'CHAPTER' && item.status !== 'ABSENT'"
          flat
          dense
          no-caps
          icon="compare"
          :label="t('sync.review.compare')"
          :aria-label="t('sync.review.compare')"
          @click="emit('compare')"
        />
        <q-toggle
          v-if="canToggle"
          :model-value="item.included"
          :aria-label="t('sync.review.include')"
          :disable="disabled"
          @update:model-value="(v: boolean) => emit('decide', { include: v })"
        >
          <q-tooltip>{{ item.included ? t('sync.review.include') : t('sync.review.excluded') }}</q-tooltip>
        </q-toggle>
      </div>
    </q-item-section>
  </q-item>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuasar } from 'quasar'
import ChapterStatusBadge from 'components/stories/ChapterStatusBadge.vue'
import { EXCLUDED_BY_ADMIN, STATUS_COLOR, STATUS_ICON } from 'src/sync/review'
import type { ChapterStatus } from 'src/types/story'
import type { SyncDecision, SyncItem, SyncNotice } from 'src/types/sync'

const props = defineProps<{ item: SyncItem; label?: string | null; disabled?: boolean }>()
const emit = defineEmits<{
  decide: [decision: Omit<SyncDecision, 'itemKey'>]
  compare: []
}>()
const { t, te } = useI18n()
const $q = useQuasar()
/** En pantallas pequeñas la etiqueta va con el texto y los controles debajo, para que nada se salga. */
const compact = computed(() => $q.screen.lt.sm)

const has = (code: string) => props.item.notices.some((n) => n.code === code)
const excluded = computed(() => !props.item.included && has(EXCLUDED_BY_ADMIN))
const dimmed = computed(() => !props.item.included && props.item.status !== 'UNCHANGED')

/** Se puede incluir o excluir lo que cambia algo; un conflicto se decide con la lista. */
const canToggle = computed(
  () => (props.item.status === 'NEW' || props.item.status === 'MODIFIED') && !showChoice.value,
)
const canUpdateSlug = computed(
  () =>
    props.item.kind === 'CHAPTER' &&
    props.item.status === 'MODIFIED' &&
    props.item.included &&
    !!props.item.changes &&
    props.item.changes.titleTo !== null &&
    props.item.changes.titleTo !== props.item.changes.titleFrom,
)

/** La lista aparece en los conflictos y en lo que el administrador ya decidio (para poder cambiarlo). */
const showChoice = computed(
  () =>
    props.item.kind === 'CHAPTER' &&
    (props.item.status === 'CONFLICT' ||
      has('MATCHED_BY_ADMIN') ||
      has('CREATED_BY_ADMIN') ||
      (excluded.value && props.item.candidates.length > 0)),
)

const choice = computed(() => {
  if (excluded.value) return 'EXCLUDE'
  if (has('CREATED_BY_ADMIN')) return 'NEW'
  if (has('MATCHED_BY_ADMIN')) return props.item.targetId
  return null
})

const choices = computed(() => [
  ...props.item.candidates.map((c) => ({
    value: c.targetId,
    label:
      t('sync.review.matchTo', { title: c.title, score: Math.round(c.score * 100) }) +
      (c.bookTitle ? ` · ${t('sync.review.candidateBook', { book: c.bookTitle })}` : '') +
      (te(`sync.reasons.${c.reason}`) ? ` · ${t(`sync.reasons.${c.reason}`)}` : ''),
  })),
  { value: 'NEW', label: t('sync.review.matchNew') },
  { value: 'EXCLUDE', label: t('sync.review.matchExclude') },
])

function choose(value: string) {
  if (value === 'EXCLUDE') emit('decide', { include: false })
  else emit('decide', { include: true, matchTo: value })
}

const details = computed(() => {
  const c = props.item.changes
  const result: string[] = []
  if (c?.titleFrom && c.titleTo && c.titleFrom !== c.titleTo) result.push(t('sync.review.renamed', { title: c.titleFrom }))
  else if (props.item.targetTitle && props.item.title && props.item.targetTitle !== props.item.title) {
    result.push(t('sync.review.currentIn', { title: props.item.targetTitle }))
  }
  if (c && props.item.kind === 'CHAPTER') {
    result.push(
      props.item.status === 'NEW'
        ? t('sync.review.wordsNew', { n: c.wordsTo })
        : t('sync.review.words', { from: c.wordsFrom, to: c.wordsTo }),
    )
    if (c.imagesAdded || c.imagesRemoved) {
      result.push(t('sync.review.images', { added: c.imagesAdded, removed: c.imagesRemoved }))
    }
  }
  return result
})

const visibleNotices = computed(() => props.item.notices.filter((n) => n.code !== EXCLUDED_BY_ADMIN))

function noticeText(notice: SyncNotice) {
  const key = `sync.notices.${notice.code}`
  return te(key) ? t(key) : notice.code
}

const noticeClass = (n: SyncNotice) =>
  n.level === 'ERROR' ? 'text-negative' : n.level === 'WARNING' ? 'text-warning' : 'text-muted'
const noticeIcon = (n: SyncNotice) => (n.level === 'ERROR' ? 'error' : n.level === 'WARNING' ? 'warning' : 'info')
</script>

<style lang="scss">
.sync-item--book {
  background: rgba(127, 127, 127, 0.06);
}

.sync-item--off {
  opacity: 0.6;
}

.sync-item__status {
  min-width: 108px;
  justify-content: center;
}

.sync-item__choice {
  width: 100%;
  max-width: 560px;

  .q-field__native {
    min-width: 0;

    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
}

.sync-item__main .q-toggle {
  max-width: 100%;

  .q-toggle__label {
    white-space: normal;
  }
}

.sync-item__main {
  min-width: 0;
}

.sync-item {
  flex-wrap: wrap;
}

.sync-item__actions {
  flex: 0 0 100%;
  align-items: flex-end;
  padding-left: 0 !important;
  margin-top: 4px;
}
</style>
