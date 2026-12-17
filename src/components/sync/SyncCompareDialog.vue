<template>
  <q-dialog ref="dialogRef" maximized @hide="onDialogHide">
    <q-card class="column no-wrap sync-compare">
      <q-card-section class="row items-center no-wrap q-pb-sm">
        <div class="col text-h6 ellipsis">{{ t('sync.compare.title', { title: item.title ?? item.targetTitle ?? '' }) }}</div>
        <q-btn flat round icon="close" :aria-label="t('sync.compare.close')" @click="onDialogCancel" />
      </q-card-section>
      <q-separator />
      <q-card-section v-if="loading" class="col">
        <q-skeleton v-for="n in 6" :key="n" type="text" class="q-mb-sm" />
      </q-card-section>
      <q-banner v-else-if="error" class="bg-negative text-white" role="alert">{{ error }}</q-banner>
      <div v-else-if="comparison" class="col row no-wrap sync-compare__panes">
        <section class="col sync-compare__pane" :aria-label="t('sync.compare.incoming')">
          <div class="text-overline text-gold">{{ t('sync.compare.incoming') }}</div>
          <h2 class="text-h6 q-mt-none">{{ comparison.title }}</h2>
          <ChapterContent v-if="incoming" :content="incoming" />
        </section>
        <q-separator vertical />
        <section class="col sync-compare__pane" :aria-label="t('sync.compare.current')">
          <div class="text-overline text-gold">{{ t('sync.compare.current') }}</div>
          <template v-if="current">
            <h2 class="text-h6 q-mt-none">{{ comparison.currentTitle }}</h2>
            <ChapterContent :content="current" />
          </template>
          <p v-else class="text-muted">{{ t('sync.compare.none') }}</p>
        </section>
      </div>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDialogPluginComponent } from 'quasar'
import { useI18n } from 'vue-i18n'
import type { JSONContent } from '@tiptap/core'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import ChapterContent from 'components/stories/ChapterContent.vue'
import { withLocalImages } from 'src/sync/review'
import type { ApiEnvelope } from 'src/types/api'
import type { ChapterComparison, SyncItem } from 'src/types/sync'

/** El capitulo del documento junto al del sitio, pintados igual que en la lectura publica. */
const props = defineProps<{ sessionId: string; item: SyncItem; localImages: Map<string, string> }>()
defineEmits([...useDialogPluginComponent.emits])
const { dialogRef, onDialogHide, onDialogCancel } = useDialogPluginComponent()
const { t } = useI18n()

const loading = ref(true)
const error = ref<string | null>(null)
const comparison = ref<ChapterComparison | null>(null)
const incoming = computed(() =>
  comparison.value?.incoming ? (withLocalImages(comparison.value.incoming, props.localImages) as JSONContent) : null,
)
const current = computed(() => (comparison.value?.current as JSONContent | null) ?? null)

onMounted(async () => {
  try {
    const { data } = await api.get<ApiEnvelope<ChapterComparison>>(
      `/api/admin/sync/sessions/${props.sessionId}/items/${encodeURIComponent(props.item.key)}/content`,
    )
    comparison.value = data.data
  } catch (e) {
    error.value = apiErrorMessage(e)
  } finally {
    loading.value = false
  }
})
</script>

<style lang="scss">
.sync-compare__panes {
  overflow: hidden;
}

.sync-compare__pane {
  overflow-y: auto;
  padding: 16px 24px;
  min-width: 0;
}

@media (max-width: 767px) {
  .sync-compare__panes {
    flex-direction: column;
    overflow-y: auto;
  }

  .sync-compare__pane {
    overflow: visible;
  }
}
</style>
