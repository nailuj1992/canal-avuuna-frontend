<template>
  <q-page class="ca-page chapter-editor-page">
    <q-banner v-if="loadFailed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('stories.loadError') }}
      <template #action><q-btn flat no-caps :label="t('common.retry')" @click="load" /></template>
    </q-banner>

    <div v-if="loading" class="column q-gutter-md">
      <q-skeleton type="rect" height="56px" />
      <q-skeleton type="rect" height="420px" />
    </div>

    <q-form v-else-if="!loadFailed" @submit="save">
      <div class="row items-center q-mb-md q-col-gutter-sm">
        <div class="col-12 col-sm">
          <q-btn flat dense no-caps icon="arrow_back" :label="t('stories.admin.backToStory')" :to="backTo" />
          <div class="q-mt-xs">
            <ChapterStatusBadge v-if="chapter" :status="chapter.status" :publish-at="chapter.publishAt" />
            <q-badge v-else color="grey-7" :label="t('stories.admin.unsaved')" />
            <span v-if="dirty" class="text-caption text-muted q-ml-sm">{{ t('stories.admin.pendingChanges') }}</span>
          </div>
        </div>
        <div class="col-auto row q-gutter-sm">
          <q-btn
            v-if="chapter"
            outline
            no-caps
            color="primary"
            icon="translate"
            :label="t('adaptation.open')"
            :disable="saving"
            :to="{ name: 'admin-adaptation', params: { chapterId: chapter.id } }"
          />
          <q-btn
            outline
            no-caps
            color="primary"
            icon="event"
            :label="t('stories.publication.title')"
            :disable="saving"
            @click="openPublication"
          />
          <q-btn
            unelevated
            no-caps
            color="primary"
            icon="save"
            type="submit"
            :label="t('common.save')"
            :loading="saving"
          >
            <q-tooltip>Ctrl+S</q-tooltip>
          </q-btn>
        </div>
      </div>

      <div class="row q-col-gutter-md q-mb-md">
        <q-input
          v-model="form.title"
          class="col-12 col-sm-7"
          outlined
          :label="t('stories.admin.chapterTitle')"
          :maxlength="150"
          :rules="[(v: string) => v.trim() !== '' || t('stories.admin.required')]"
          @update:model-value="onTitle"
        />
        <q-input
          v-model="form.slug"
          class="col-12 col-sm-5"
          outlined
          :label="t('stories.admin.slug')"
          :maxlength="80"
          :rules="[(v: string) => isSlug(v) || t('stories.admin.slugInvalid')]"
          @update:model-value="slugTouched = true"
        />
      </div>

      <ChapterEditor v-model="form.content" />
    </q-form>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { JSONContent } from '@tiptap/core'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminChapter, ChapterInput } from 'src/types/story'
import ChapterEditor from 'components/stories/ChapterEditor.vue'
import ChapterStatusBadge from 'components/stories/ChapterStatusBadge.vue'
import PublicationDialog from 'components/stories/PublicationDialog.vue'
import { EMPTY_DOC, isSlug, slugify } from 'components/stories/story'

const { t } = useI18n()
const $q = useQuasar()
const route = useRoute()
const router = useRouter()

const chapter = ref<AdminChapter | null>(null)
const loading = ref(true)
const loadFailed = ref(false)
const saving = ref(false)
const slugTouched = ref(false)
const form = reactive<{ title: string; slug: string; content: JSONContent }>({
  title: '',
  slug: '',
  content: EMPTY_DOC,
})
// Lo ultimo guardado (o cargado): con eso se sabe si hay cambios sin guardar.
const savedSnapshot = ref('')
const snapshot = () => JSON.stringify([form.title, form.slug, form.content])
// Vuelve al relato del capitulo (al crear, viene en la URL).
const backTo = computed(() => {
  const storyId = chapter.value?.storyId ?? (route.params.storyId as string | undefined)
  return storyId ? { name: 'admin-story', params: { storyId } } : { name: 'admin-stories' }
})
const dirty = computed(() => !loading.value && snapshot() !== savedSnapshot.value)

function apply(data: AdminChapter) {
  chapter.value = data
  form.title = data.title
  form.slug = data.slug
  form.content = data.content
  slugTouched.value = true
  savedSnapshot.value = snapshot()
}

async function load() {
  loading.value = true
  loadFailed.value = false
  try {
    const chapterId = route.params.chapterId as string | undefined
    if (chapterId) {
      const { data } = await api.get<ApiEnvelope<AdminChapter>>(`/api/admin/chapters/${encodeURIComponent(chapterId)}`)
      apply(data.data)
    } else {
      chapter.value = null
      form.title = ''
      form.slug = ''
      form.content = EMPTY_DOC
      slugTouched.value = false
      savedSnapshot.value = snapshot()
    }
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}

function onTitle(value: string | number | null) {
  if (!slugTouched.value) form.slug = slugify(String(value ?? ''))
}

/** Guarda; devuelve false si fallo. Un capitulo nuevo pasa a su URL de edicion tras el primer guardado. */
async function save(): Promise<boolean> {
  if (!form.title.trim() || !isSlug(form.slug)) {
    $q.notify({ type: 'warning', message: t('stories.admin.fixFields') })
    return false
  }
  saving.value = true
  const body: ChapterInput = { title: form.title.trim(), slug: form.slug, content: form.content }
  try {
    if (chapter.value) {
      const { data } = await api.put<ApiEnvelope<AdminChapter>>(`/api/admin/chapters/${chapter.value.id}`, {
        ...body,
        version: chapter.value.version,
      })
      apply(data.data)
    } else {
      const bookId = encodeURIComponent(route.params.bookId as string)
      const { data } = await api.post<ApiEnvelope<AdminChapter>>(`/api/admin/books/${bookId}/chapters`, body)
      apply(data.data)
      await router.replace({ name: 'admin-chapter', params: { chapterId: data.data.id } })
    }
    $q.notify({ type: 'positive', message: t('stories.admin.saved'), timeout: 1500 })
    return true
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error), timeout: 8000 })
    return false
  } finally {
    saving.value = false
  }
}

async function openPublication() {
  // Se publica lo guardado: si hay cambios pendientes (o es nuevo), primero se guarda.
  if ((dirty.value || !chapter.value) && !(await save())) return
  if (!chapter.value) return
  $q.dialog({ component: PublicationDialog, componentProps: { chapter: chapter.value } }).onOk(
    (updated: AdminChapter) => {
      apply(updated)
      $q.notify({ type: 'positive', message: t('stories.publication.saved') })
    },
  )
}

function onKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    if (!saving.value) void save()
  }
}

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value) event.preventDefault()
}

onBeforeRouteLeave((to) => {
  // Cambio de URL tras crear el capitulo: no es salir del editor.
  if (to.name === 'admin-chapter' && chapter.value && to.params.chapterId === chapter.value.id) return true
  if (!dirty.value) return true
  return new Promise<boolean>((resolve) => {
    $q.dialog({
      title: t('stories.admin.leaveTitle'),
      message: t('stories.admin.leaveText'),
      cancel: { flat: true, noCaps: true, label: t('stories.admin.stay') },
      ok: { unelevated: true, noCaps: true, color: 'negative', label: t('stories.admin.leave') },
      persistent: true,
    })
      .onOk(() => resolve(true))
      .onCancel(() => resolve(false))
  })
})

watch(
  () => route.params.chapterId,
  (id) => {
    if (!chapter.value || id !== chapter.value.id) void load()
  },
)

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('beforeunload', onBeforeUnload)
  void load()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', onBeforeUnload)
})
</script>

<style lang="scss">
.chapter-editor-page {
  max-width: 960px;
}
</style>
