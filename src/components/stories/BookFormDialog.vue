<template>
  <q-dialog ref="dialogRef" persistent @hide="onDialogHide">
    <q-card class="q-dialog-plugin" style="width: 560px; max-width: 95vw">
      <q-form @submit="submit">
        <q-card-section>
          <div class="text-h6">{{ book ? t('stories.admin.editBook') : t('stories.admin.newBook') }}</div>
        </q-card-section>

        <q-card-section class="q-gutter-md">
          <q-select
            v-model="form.kind"
            :options="kindOptions"
            emit-value
            map-options
            outlined
            :label="t('stories.admin.kind')"
          />
          <q-input
            v-model="form.title"
            outlined
            :label="t('stories.admin.bookTitle')"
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
import { computed, reactive, ref } from 'vue'
import { useDialogPluginComponent, useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminBook, BookInput, BookKind } from 'src/types/story'
import { isSlug, slugify } from './story'

const props = defineProps<{ storyId: string; book?: AdminBook | null; takenKinds?: BookKind[] }>()
defineEmits([...useDialogPluginComponent.emits])

const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent()
const { t } = useI18n()
const $q = useQuasar()
const saving = ref(false)
// La direccion sigue al titulo hasta que se edita a mano (o si el libro ya existia: no cambiar URLs publicadas).
const slugTouched = ref(Boolean(props.book))

const form = reactive<BookInput>({
  kind: props.book?.kind ?? (props.takenKinds?.includes('PROLOGUE') ? 'BOOK' : 'PROLOGUE'),
  title: props.book?.title ?? '',
  slug: props.book?.slug ?? '',
  description: props.book?.description ?? '',
})

// Un relato tiene como mucho un prologo y un epilogo: si ya existe (y no es este libro), no se ofrece.
const kindOptions = computed(() =>
  (['PROLOGUE', 'BOOK', 'EPILOGUE'] as const).map((value) => ({
    value,
    label: t(`stories.kind.${value}`),
    disable: value !== 'BOOK' && value !== props.book?.kind && (props.takenKinds ?? []).includes(value),
  })),
)

function onTitle(value: string | number | null) {
  if (!slugTouched.value) form.slug = slugify(String(value ?? ''))
}

async function submit() {
  saving.value = true
  const body: BookInput = { ...form, title: form.title.trim(), description: form.description?.trim() || null }
  try {
    const { data } = props.book
      ? await api.put<ApiEnvelope<AdminBook>>(`/api/admin/books/${props.book.id}`, body)
      : await api.post<ApiEnvelope<AdminBook>>(`/api/admin/stories/${props.storyId}/books`, body)
    onDialogOK(data.data)
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    saving.value = false
  }
}
</script>
