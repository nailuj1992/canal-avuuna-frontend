<template>
  <q-dialog ref="dialogRef" persistent @hide="onDialogHide">
    <q-card class="q-dialog-plugin" style="width: 480px; max-width: 95vw">
      <q-form @submit="submit">
        <q-card-section>
          <div class="text-h6">{{ t('stories.publication.title') }}</div>
          <div class="text-caption text-muted">{{ chapter.title }}</div>
        </q-card-section>

        <q-card-section class="q-pt-none">
          <q-option-group v-model="mode" :options="options" type="radio" />
          <q-input
            v-if="mode === 'SCHEDULE'"
            v-model="when"
            class="q-mt-md"
            outlined
            type="datetime-local"
            :min="minLocal"
            :label="t('stories.publication.when')"
            :hint="t('stories.publication.timezone', { zone })"
            :rules="[(v: string) => isFuture(v) || t('stories.publication.future')]"
          />
          <p v-if="mode === 'NOW' && chapter.status === 'PUBLISHED'" class="text-caption text-muted q-mt-md q-mb-none">
            {{ t('stories.publication.alreadyPublished') }}
          </p>
        </q-card-section>

        <q-card-actions align="right">
          <q-btn flat no-caps :label="t('common.cancel')" :disable="saving" @click="onDialogCancel" />
          <q-btn unelevated no-caps color="primary" type="submit" :label="t('common.save')" :loading="saving" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDialogPluginComponent, useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminChapter, ChapterStatus, PublicationMode } from 'src/types/story'

const props = defineProps<{
  chapter: { id: string; title: string; status: ChapterStatus; publishAt: string | null }
}>()
defineEmits([...useDialogPluginComponent.emits])

const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent()
const { t } = useI18n()
const $q = useQuasar()
const saving = ref(false)
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone

/** "2026-12-24T18:00" en hora local, el formato de <input type="datetime-local">. */
function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function defaultWhen(): string {
  if (props.chapter.status === 'SCHEDULED' && props.chapter.publishAt) {
    return toLocalInput(new Date(props.chapter.publishAt))
  }
  // Mañana a las 18:00, una hora razonable para publicar.
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(18, 0, 0, 0)
  return toLocalInput(tomorrow)
}

const initialMode: PublicationMode =
  props.chapter.status === 'SCHEDULED' ? 'SCHEDULE' : props.chapter.status === 'PUBLISHED' ? 'NOW' : 'DRAFT'
const mode = ref<PublicationMode>(initialMode)
const when = ref(defaultWhen())
const minLocal = toLocalInput(new Date())

const options = computed(() => [
  { value: 'DRAFT', label: t('stories.publication.draft') },
  { value: 'NOW', label: t('stories.publication.now') },
  { value: 'SCHEDULE', label: t('stories.publication.schedule') },
])

const isFuture = (value: string) => Boolean(value) && new Date(value).getTime() > Date.now()

async function submit() {
  saving.value = true
  const body = {
    mode: mode.value,
    publishAt: mode.value === 'SCHEDULE' ? new Date(when.value).toISOString() : null,
  }
  try {
    const { data } = await api.put<ApiEnvelope<AdminChapter>>(
      `/api/admin/chapters/${props.chapter.id}/publication`,
      body,
    )
    onDialogOK(data.data)
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    saving.value = false
  }
}
</script>
