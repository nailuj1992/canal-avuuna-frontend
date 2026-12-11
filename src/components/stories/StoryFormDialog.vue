<template>
  <q-dialog ref="dialogRef" persistent @hide="onDialogHide">
    <q-card class="q-dialog-plugin" style="width: 560px; max-width: 95vw">
      <q-form @submit="submit">
        <q-card-section>
          <div class="text-h6">{{ story ? t('stories.admin.editStory') : t('stories.admin.newStory') }}</div>
        </q-card-section>

        <q-card-section class="q-gutter-md">
          <q-input
            v-model="form.title"
            outlined
            :label="t('stories.admin.storyTitle')"
            :maxlength="150"
            counter
            :rules="[(v: string) => v.trim() !== '' || t('stories.admin.required')]"
            @update:model-value="onTitle"
          />
          <q-input
            v-model="form.slug"
            outlined
            :label="t('stories.admin.slug')"
            :hint="t('stories.admin.slugHint', { slug: form.slug || '…' })"
            :maxlength="80"
            :rules="[(v: string) => isSlug(v) || t('stories.admin.slugInvalid')]"
            @update:model-value="slugTouched = true"
          />
          <q-input
            v-model="form.description"
            outlined
            autogrow
            type="textarea"
            :label="t('stories.admin.description')"
            :maxlength="1000"
            counter
          />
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
import { reactive, ref } from 'vue'
import { useDialogPluginComponent, useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminStory, StoryInput } from 'src/types/story'
import { isSlug, slugify } from './story'

const props = defineProps<{ story?: AdminStory | null }>()
defineEmits([...useDialogPluginComponent.emits])

const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent()
const { t } = useI18n()
const $q = useQuasar()
const saving = ref(false)
// La direccion sigue al titulo hasta que se edita a mano (o si ya existia: no cambiar URLs publicadas).
const slugTouched = ref(Boolean(props.story))

const form = reactive<StoryInput>({
  title: props.story?.title ?? '',
  slug: props.story?.slug ?? '',
  description: props.story?.description ?? '',
})

function onTitle(value: string | number | null) {
  if (!slugTouched.value) form.slug = slugify(String(value ?? ''))
}

async function submit() {
  saving.value = true
  const body: StoryInput = { ...form, title: form.title.trim(), description: form.description?.trim() || null }
  try {
    const { data } = props.story
      ? await api.put<ApiEnvelope<AdminStory>>(`/api/admin/stories/${props.story.id}`, body)
      : await api.post<ApiEnvelope<AdminStory>>('/api/admin/stories', body)
    onDialogOK(data.data)
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    saving.value = false
  }
}
</script>
