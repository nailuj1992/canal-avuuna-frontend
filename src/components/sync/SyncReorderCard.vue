<template>
  <q-card flat bordered class="sync-reorder q-mb-md">
    <q-card-section>
      <div class="row items-center no-wrap q-mb-xs">
        <q-icon name="swap_vert" color="info" size="sm" class="q-mr-sm" />
        <div class="text-subtitle1 text-weight-bold">{{ t('sync.reorder.title') }}</div>
      </div>
      <p class="text-muted q-mb-sm">{{ t('sync.reorder.text') }}</p>

      <div v-for="(change, ci) in changes" :key="change.parentId ?? `books-${ci}`" class="q-mb-md">
        <div class="text-weight-medium q-mb-xs">
          {{
            change.kind === 'BOOK'
              ? t('sync.reorder.books')
              : t('sync.reorder.chapters', { book: change.parentTitle ?? '' })
          }}
        </div>
        <div class="row q-col-gutter-md">
          <div class="col-12 col-sm-6">
            <div class="text-caption text-muted">{{ t('sync.reorder.current') }}</div>
            <ol class="sync-reorder__list">
              <li
                v-for="entry in change.current"
                :key="`c-${entry.id}`"
                :class="{ 'text-muted': !inDocument(change, entry) }"
              >
                {{ entry.title }}
              </li>
            </ol>
          </div>
          <div class="col-12 col-sm-6">
            <div class="text-caption text-muted">{{ t('sync.reorder.proposed') }}</div>
            <ol class="sync-reorder__list">
              <li
                v-for="entry in change.proposed"
                :key="`p-${entry.id ?? entry.itemKey}`"
                :class="{ 'sync-reorder__moved': moved(change, entry), 'text-muted': !entry.itemKey }"
              >
                {{ entry.title }}
                <q-badge v-if="!entry.id" outline color="positive" class="q-ml-xs">{{ t('sync.status.NEW') }}</q-badge>
                <q-badge v-else-if="moved(change, entry)" outline color="info" class="q-ml-xs">
                  {{ t('sync.reorder.moves') }}
                </q-badge>
                <span v-if="!entry.itemKey" class="text-caption q-ml-xs">({{ t('sync.reorder.keeps') }})</span>
              </li>
            </ol>
          </div>
        </div>
      </div>

      <q-toggle
        :model-value="accepted"
        :disable="disabled"
        color="primary"
        :label="t('sync.reorder.accept')"
        @update:model-value="(v: boolean) => emit('update:accepted', v)"
      />
      <div class="text-caption text-muted">
        {{ accepted ? t('sync.reorder.acceptedHint') : t('sync.reorder.notAcceptedHint') }}
      </div>
    </q-card-section>
  </q-card>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { OrderChange, OrderEntry } from 'src/types/sync'

defineProps<{ changes: OrderChange[]; accepted: boolean; disabled?: boolean }>()
const emit = defineEmits<{ 'update:accepted': [value: boolean] }>()
const { t } = useI18n()

/** Lo existente que cambia de lugar respecto de lo demas que ya existe. */
function moved(change: OrderChange, entry: OrderEntry) {
  if (!entry.id) return false
  const existing = change.proposed.filter((e) => e.id !== null)
  return change.current.findIndex((e) => e.id === entry.id) !== existing.findIndex((e) => e.id === entry.id)
}

const inDocument = (change: OrderChange, entry: OrderEntry) =>
  change.proposed.some((e) => e.id === entry.id && e.itemKey !== null)
</script>

<style lang="scss">
.sync-reorder {
  border-color: rgba(33, 150, 243, 0.45);

  &__list {
    margin: 4px 0 0;
    padding-left: 1.5em;

    li {
      padding: 2px 0;
      overflow-wrap: anywhere;
    }
  }

  &__moved {
    font-weight: 600;
  }
}
</style>
