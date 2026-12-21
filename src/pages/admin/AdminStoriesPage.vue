<template>
  <q-page class="ca-page">
    <div class="row items-center q-mb-md q-col-gutter-sm">
      <div class="col-12 col-sm">
        <h1 class="text-h5 q-my-none">{{ t('stories.admin.title') }}</h1>
        <p class="text-muted q-mb-none">{{ t('stories.admin.subtitle') }}</p>
      </div>
      <div class="col-auto row q-gutter-sm">
        <q-btn outline no-caps color="primary" icon="upload_file" :label="t('sync.actionNew')" :to="{ name: 'admin-sync-new' }" />
        <q-btn
          outline
          no-caps
          color="primary"
          icon="translate"
          :label="t('adaptation.glossary.open')"
          :to="{ name: 'admin-adaptation-glossary' }"
        />
        <q-btn
          outline
          no-caps
          color="primary"
          icon="history"
          :label="t('adaptation.history.open')"
          :to="{ name: 'admin-ai-history' }"
        />
        <q-btn unelevated no-caps color="primary" icon="add" :label="t('stories.admin.newStory')" @click="openStory(null)" />
      </div>
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('stories.loadError') }}
      <template #action><q-btn flat no-caps :label="t('common.retry')" @click="load" /></template>
    </q-banner>

    <div v-if="loading" class="column q-gutter-sm">
      <q-skeleton v-for="n in 2" :key="n" type="rect" height="96px" />
    </div>

    <div v-else-if="stories.length === 0 && !failed" class="ca-card q-pa-xl text-center text-muted">
      {{ t('stories.admin.noStories') }}
    </div>

    <q-list v-else class="ca-card" separator>
      <q-item v-for="(story, index) in stories" :key="story.id" class="q-py-md">
        <q-item-section side class="q-pr-sm">
          <div class="column">
            <q-btn
              flat
              round
              dense
              size="sm"
              icon="keyboard_arrow_up"
              :disable="index === 0 || busy"
              :aria-label="t('stories.admin.moveUp', { name: story.title })"
              @click="move(index, -1)"
            />
            <q-btn
              flat
              round
              dense
              size="sm"
              icon="keyboard_arrow_down"
              :disable="index === stories.length - 1 || busy"
              :aria-label="t('stories.admin.moveDown', { name: story.title })"
              @click="move(index, 1)"
            />
          </div>
        </q-item-section>
        <q-item-section>
          <q-item-label class="text-subtitle1 text-weight-bold">
            <router-link :to="{ name: 'admin-story', params: { storyId: story.id } }" class="chapter-link">
              {{ story.title }}
            </router-link>
          </q-item-label>
          <q-item-label caption>/relatos/{{ story.slug }}</q-item-label>
          <q-item-label caption>{{ summary(story) }}</q-item-label>
        </q-item-section>
        <q-item-section side>
          <div class="row no-wrap items-center">
            <q-btn
              flat
              no-caps
              color="primary"
              icon="menu_book"
              :label="$q.screen.gt.xs ? t('stories.admin.openStory') : undefined"
              :aria-label="t('stories.admin.openStory')"
              :to="{ name: 'admin-story', params: { storyId: story.id } }"
            />
            <q-btn flat round dense icon="edit" :aria-label="t('common.edit')" @click="openStory(story)" />
            <q-btn
              flat
              round
              dense
              icon="delete"
              color="negative"
              :disable="busy"
              :aria-label="t('common.delete')"
              @click="confirmDelete(story)"
            />
          </div>
        </q-item-section>
      </q-item>
    </q-list>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminStory } from 'src/types/story'
import StoryFormDialog from 'components/stories/StoryFormDialog.vue'

const { t } = useI18n()
const $q = useQuasar()
const stories = ref<AdminStory[]>([])
const loading = ref(true)
const failed = ref(false)
const busy = ref(false)

function summary(story: AdminStory) {
  const chapters = story.books.flatMap((b) => b.chapters)
  const published = chapters.filter((c) => c.status === 'PUBLISHED').length
  const books = story.books.length
  return [
    t('stories.bookCount', { n: books }, books),
    t('stories.chapterCount', { n: chapters.length }, chapters.length),
    t('stories.publishedCount', { n: published }, published),
  ].join(' · ')
}

async function load() {
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<AdminStory[]>>('/api/admin/stories')
    stories.value = data.data
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

async function run(action: () => Promise<unknown>, successKey: string) {
  busy.value = true
  try {
    await action()
    $q.notify({ type: 'positive', message: t(successKey) })
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    await load()
    busy.value = false
  }
}

function move(index: number, delta: number) {
  const ids = stories.value.map((s) => s.id)
  const target = index + delta
  ;[ids[index], ids[target]] = [ids[target] as string, ids[index] as string]
  void run(() => api.put('/api/admin/stories/order', { ids }), 'stories.admin.reordered')
}

function openStory(story: AdminStory | null) {
  $q.dialog({ component: StoryFormDialog, componentProps: { story } }).onOk(() => {
    $q.notify({ type: 'positive', message: t(story ? 'stories.admin.storyUpdated' : 'stories.admin.storyCreated') })
    void load()
  })
}

function confirmDelete(story: AdminStory) {
  if (story.books.length > 0) {
    $q.notify({ type: 'warning', message: t('stories.admin.storyNotEmpty') })
    return
  }
  $q.dialog({
    title: t('stories.admin.deleteStoryTitle'),
    message: t('stories.admin.deleteText', { name: story.title }),
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { unelevated: true, noCaps: true, color: 'negative', label: t('common.delete') },
    persistent: true,
  }).onOk(() => void run(() => api.delete(`/api/admin/stories/${story.id}`), 'stories.admin.storyDeleted'))
}

onMounted(load)
</script>
