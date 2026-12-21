<template>
  <q-page class="ca-page">
    <q-btn flat dense no-caps icon="arrow_back" :label="t('stories.admin.allStories')" :to="{ name: 'admin-stories' }" />
    <div class="row items-center q-my-md q-col-gutter-sm">
      <div class="col-12 col-sm">
        <div class="text-overline text-gold">{{ t('stories.admin.story') }}</div>
        <h1 class="text-h5 q-my-none">{{ story?.title ?? '…' }}</h1>
        <p v-if="story" class="text-muted q-mb-none">/relatos/{{ story.slug }}</p>
      </div>
      <div class="col-auto row q-gutter-sm">
        <q-btn
          outline
          no-caps
          color="primary"
          icon="download"
          :label="t('stories.admin.export')"
          :disable="!story"
          :loading="exporting"
          @click="exportStory"
        />
        <q-btn
          outline
          no-caps
          color="primary"
          icon="sync"
          :label="t('sync.action')"
          :disable="!story"
          :to="story ? { name: 'admin-sync', params: { storyId: story.id } } : undefined"
        />
        <q-btn
          outline
          no-caps
          color="primary"
          icon="payments"
          :label="t('adaptation.costs.open')"
          :disable="!story"
          :to="story ? { name: 'admin-adaptation-costs', params: { storyId: story.id } } : undefined"
        />
        <q-btn
          outline
          no-caps
          color="primary"
          icon="translate"
          :label="t('adaptation.titles.open')"
          :disable="!story"
          :to="story ? { name: 'admin-adaptation-titles', params: { storyId: story.id } } : undefined"
        />
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="add"
          :label="t('stories.admin.newBook')"
          :disable="!story"
          @click="openBook(null)"
        />
      </div>
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('stories.loadError') }}
      <template #action><q-btn flat no-caps :label="t('common.retry')" @click="load" /></template>
    </q-banner>

    <div v-if="loading" class="column q-gutter-sm">
      <q-skeleton v-for="n in 3" :key="n" type="rect" height="80px" />
    </div>

    <div v-else-if="notFound" class="ca-card q-pa-xl text-center text-muted">
      {{ t('stories.admin.storyNotFound') }}
    </div>

    <div v-else-if="books.length === 0 && !failed" class="ca-card q-pa-xl text-center text-muted">
      {{ t('stories.admin.empty') }}
    </div>

    <div v-else class="column q-gutter-md">
      <section v-for="book in books" :key="book.id" class="ca-card">
        <div class="row items-center no-wrap q-pa-md q-gutter-sm">
          <!-- El prologo va siempre primero y el epilogo al final: solo los libros se ordenan a mano. -->
          <div class="column book-move">
            <template v-if="book.kind === 'BOOK'">
              <q-btn
                flat
                round
                dense
                size="sm"
                icon="keyboard_arrow_up"
                :disable="!canMove(book, -1) || busy"
                :aria-label="t('stories.admin.moveUp', { name: book.title })"
                @click="moveBook(book, -1)"
              />
              <q-btn
                flat
                round
                dense
                size="sm"
                icon="keyboard_arrow_down"
                :disable="!canMove(book, 1) || busy"
                :aria-label="t('stories.admin.moveDown', { name: book.title })"
                @click="moveBook(book, 1)"
              />
            </template>
          </div>
          <div class="col">
            <div class="text-overline text-gold">{{ kindLabel(book) }}</div>
            <div class="text-subtitle1 text-weight-bold">{{ book.title }}</div>
            <div class="text-caption text-muted">/relatos/{{ story?.slug }}/{{ book.slug }}</div>
          </div>
          <q-btn
            flat
            no-caps
            color="primary"
            icon="note_add"
            :label="$q.screen.gt.xs ? t('stories.admin.newChapter') : undefined"
            :aria-label="t('stories.admin.newChapter')"
            :to="{ name: 'admin-chapter-new', params: { storyId: book.storyId, bookId: book.id } }"
          />
          <q-btn flat round dense icon="edit" :aria-label="t('common.edit')" @click="openBook(book)" />
          <q-btn
            flat
            round
            dense
            icon="delete"
            color="negative"
            :aria-label="t('common.delete')"
            @click="confirmDeleteBook(book)"
          />
        </div>

        <q-separator />
        <div v-if="book.chapters.length === 0" class="q-pa-md text-muted text-caption">
          {{ t('stories.admin.noChapters') }}
        </div>
        <q-list v-else separator>
          <q-item v-for="(chapter, ci) in book.chapters" :key="chapter.id">
            <q-item-section side class="q-pr-sm">
              <div class="column">
                <q-btn
                  flat
                  round
                  dense
                  size="sm"
                  icon="keyboard_arrow_up"
                  :disable="ci === 0 || busy"
                  :aria-label="t('stories.admin.moveUp', { name: chapter.title })"
                  @click="moveChapter(book, ci, -1)"
                />
                <q-btn
                  flat
                  round
                  dense
                  size="sm"
                  icon="keyboard_arrow_down"
                  :disable="ci === book.chapters.length - 1 || busy"
                  :aria-label="t('stories.admin.moveDown', { name: chapter.title })"
                  @click="moveChapter(book, ci, 1)"
                />
              </div>
            </q-item-section>
            <q-item-section>
              <q-item-label class="text-weight-medium">
                <router-link :to="{ name: 'admin-chapter', params: { chapterId: chapter.id } }" class="chapter-link">
                  {{ chapter.title }}
                </router-link>
              </q-item-label>
              <q-item-label caption>
                <ChapterStatusBadge :status="chapter.status" :publish-at="chapter.publishAt" />
                <span class="q-ml-sm">{{ t('stories.words', { n: chapter.wordCount }, chapter.wordCount) }}</span>
              </q-item-label>
            </q-item-section>
            <q-item-section side>
              <div class="row no-wrap items-center">
                <q-btn
                  flat
                  round
                  dense
                  icon="event"
                  :disable="busy"
                  :aria-label="t('stories.publication.title')"
                  @click="openPublication(chapter)"
                >
                  <q-tooltip>{{ t('stories.publication.title') }}</q-tooltip>
                </q-btn>
                <q-btn
                  v-if="chapter.status === 'PUBLISHED'"
                  flat
                  round
                  dense
                  icon="open_in_new"
                  :to="{ name: 'chapter', params: { storySlug: story?.slug, bookSlug: book.slug, chapterSlug: chapter.slug } }"
                  target="_blank"
                  :aria-label="t('stories.admin.viewPublic')"
                />
                <q-btn
                  flat
                  round
                  dense
                  icon="delete"
                  color="negative"
                  :disable="busy"
                  :aria-label="t('common.delete')"
                  @click="confirmDeleteChapter(chapter)"
                />
              </div>
            </q-item-section>
          </q-item>
        </q-list>
      </section>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import { downloadFromApi } from 'src/composables/download'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminBook, AdminChapterSummary, AdminStory } from 'src/types/story'
import BookFormDialog from 'components/stories/BookFormDialog.vue'
import PublicationDialog from 'components/stories/PublicationDialog.vue'
import ChapterStatusBadge from 'components/stories/ChapterStatusBadge.vue'
import { bookNumbers, toRoman } from 'components/stories/story'

const { t } = useI18n()
const $q = useQuasar()
const exporting = ref(false)

/** Todo el relato en Markdown (con borradores): respaldo legible o para releer fuera del sitio. */
async function exportStory() {
  if (!story.value) return
  exporting.value = true
  try {
    await downloadFromApi(`/api/admin/stories/${story.value.id}/export`, `${story.value.slug}.md`)
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    exporting.value = false
  }
}

const route = useRoute()
const story = ref<AdminStory | null>(null)
const books = computed(() => story.value?.books ?? [])
const notFound = ref(false)
const loading = ref(true)
const failed = ref(false)
const busy = ref(false)
const numbers = computed(() => bookNumbers(books.value))

function kindLabel(book: AdminBook) {
  const n = numbers.value.get(book)
  return n ? t('stories.kind.numbered', { n: toRoman(n) }) : t(`stories.kind.${book.kind}`)
}

async function load() {
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<AdminStory[]>>('/api/admin/stories')
    story.value = data.data.find((s) => s.id === route.params.storyId) ?? null
    notFound.value = story.value === null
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

function swap(ids: string[], index: number, delta: number) {
  const target = index + delta
  ;[ids[index], ids[target]] = [ids[target] as string, ids[index] as string]
  return ids
}

const numbered = computed(() => books.value.filter((b) => b.kind === 'BOOK'))

function canMove(book: AdminBook, delta: number) {
  const at = numbered.value.indexOf(book) + delta
  return at >= 0 && at < numbered.value.length
}

function moveBook(book: AdminBook, delta: number) {
  // Se reordenan solo los libros; el prologo y el epilogo mantienen su sitio fijo.
  const ids = swap(numbered.value.map((b) => b.id), numbered.value.indexOf(book), delta)
  const others = books.value.filter((b) => b.kind !== 'BOOK').map((b) => b.id)
  const storyId = story.value!.id
  void run(() => api.put(`/api/admin/stories/${storyId}/books/order`, { ids: [...ids, ...others] }), 'stories.admin.reordered')
}

function moveChapter(book: AdminBook, index: number, delta: number) {
  const ids = swap(book.chapters.map((c) => c.id), index, delta)
  void run(() => api.put(`/api/admin/books/${book.id}/chapters/order`, { ids }), 'stories.admin.reordered')
}

function openBook(book: AdminBook | null) {
  const takenKinds = books.value.map((b) => b.kind)
  $q.dialog({ component: BookFormDialog, componentProps: { storyId: story.value!.id, book, takenKinds } }).onOk(() => {
    $q.notify({ type: 'positive', message: t(book ? 'stories.admin.bookUpdated' : 'stories.admin.bookCreated') })
    void load()
  })
}

function openPublication(chapter: AdminChapterSummary) {
  $q.dialog({ component: PublicationDialog, componentProps: { chapter } }).onOk(() => {
    $q.notify({ type: 'positive', message: t('stories.publication.saved') })
    void load()
  })
}

function confirmDeleteBook(book: AdminBook) {
  if (book.chapters.length > 0) {
    $q.notify({ type: 'warning', message: t('stories.admin.bookNotEmpty') })
    return
  }
  $q.dialog({
    title: t('stories.admin.deleteBookTitle'),
    message: t('stories.admin.deleteText', { name: book.title }),
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { unelevated: true, noCaps: true, color: 'negative', label: t('common.delete') },
    persistent: true,
  }).onOk(() => void run(() => api.delete(`/api/admin/books/${book.id}`), 'stories.admin.bookDeleted'))
}

function confirmDeleteChapter(chapter: AdminChapterSummary) {
  $q.dialog({
    title: t('stories.admin.deleteChapterTitle'),
    message: t('stories.admin.deleteChapterText', { name: chapter.title }),
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { unelevated: true, noCaps: true, color: 'negative', label: t('common.delete') },
    persistent: true,
  }).onOk(() => void run(() => api.delete(`/api/admin/chapters/${chapter.id}`), 'stories.admin.chapterDeleted'))
}

watch(() => route.params.storyId, load, { immediate: true })
</script>

<style lang="scss">
.book-move {
  min-width: 32px;
}

.chapter-link {
  color: inherit;
  text-decoration: none;

  &:hover {
    color: var(--ca-primary);
    text-decoration: underline;
  }
}
</style>
