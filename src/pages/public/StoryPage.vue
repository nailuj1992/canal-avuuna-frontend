<template>
  <q-page class="ca-page stories-page">
    <q-btn flat dense no-caps icon="arrow_back" :label="t('stories.allStories')" :to="{ name: 'stories' }" class="q-mb-sm" />

    <header v-if="story" class="q-mb-lg">
      <div class="text-overline text-gold">{{ t('stories.kicker') }}</div>
      <div :lang="story.locale">
        <h1 class="text-h4 q-my-xs">{{ story.title }}</h1>
        <p v-if="story.description" class="text-muted q-mb-none book-description">{{ story.description }}</p>
      </div>
      <q-btn
        v-if="progress"
        unelevated
        no-caps
        color="primary"
        icon="bookmark"
        class="q-mt-md"
        :label="`${t('stories.continueReading')}: ${progress.title}`"
        :to="{
          name: 'chapter',
          params: { storySlug: story.slug, bookSlug: progress.bookSlug, chapterSlug: progress.chapterSlug },
        }"
      />
    </header>

    <div v-if="notFound" class="ca-card q-pa-xl text-center text-muted">
      {{ t('stories.storyNotFound') }}
    </div>

    <q-banner v-else-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('stories.loadError') }}
      <template #action><q-btn flat no-caps :label="t('common.retry')" @click="load" /></template>
    </q-banner>

    <div v-else-if="loading" class="column q-gutter-md">
      <q-skeleton v-for="n in 3" :key="n" type="rect" height="140px" />
    </div>

    <div v-else class="column q-gutter-lg">
      <section v-for="book in books" :key="book.slug" class="ca-card q-pa-lg" :aria-labelledby="`book-${book.slug}`">
        <div class="text-overline text-gold">{{ kindLabel(book) }}</div>
        <div :lang="book.locale">
          <h2 :id="`book-${book.slug}`" class="text-h5 q-my-xs">{{ book.title }}</h2>
          <p v-if="book.description" class="text-muted book-description">{{ book.description }}</p>
        </div>
        <ol class="chapter-list">
          <li v-for="chapter in book.chapters" :key="chapter.slug">
            <router-link
              :to="{ name: 'chapter', params: { storySlug: story!.slug, bookSlug: book.slug, chapterSlug: chapter.slug } }"
              class="chapter-list__link"
            >
              <span class="chapter-list__title" :lang="chapter.locale">
                {{ chapter.title }}
                <!-- Elegido otro idioma, pero este capitulo aun se lee en el original. -->
                <q-badge
                  v-if="untranslated(chapter.locale)"
                  outline
                  color="grey-7"
                  class="q-ml-xs"
                  :label="t('adaptation.public.originalBadge')"
                  :aria-label="t('adaptation.public.notTranslated')"
                  :title="t('adaptation.public.notTranslated')"
                />
              </span>
              <span class="text-caption text-muted">
                {{ formatDate(chapter.publishedAt) }} ·
                {{ t('stories.minutes', { n: readingMinutes(chapter.wordCount) }) }}
              </span>
            </router-link>
          </li>
        </ol>
      </section>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import type { ApiEnvelope } from 'src/types/api'
import type { PublicStory, StoryBook } from 'src/types/story'
import { formatDate } from 'components/videos/format'
import { bookNumbers, readingMinutes, toRoman } from 'components/stories/story'
import { loadProgress } from 'components/stories/progress'
import { contentLocale, contentParams } from 'src/i18n/content'

const { t } = useI18n()
const route = useRoute()
const story = ref<PublicStory | null>(null)
const books = computed(() => story.value?.books ?? [])
const loading = ref(true)
const failed = ref(false)
const notFound = ref(false)
const numbers = computed(() => bookNumbers(books.value))

/** Ultimo capitulo leido en este navegador, si sigue publicado, con su titulo en el idioma elegido ahora. */
const progress = computed(() => {
  if (!story.value) return null
  const saved = loadProgress(story.value.slug)
  if (!saved) return null
  const chapter = books.value
    .find((b) => b.slug === saved.bookSlug)
    ?.chapters.find((c) => c.slug === saved.chapterSlug)
  return chapter ? { ...saved, title: chapter.title } : null
})

const untranslated = (locale: string | undefined) => contentLocale.value !== 'es' && locale === 'es'


function kindLabel(book: StoryBook) {
  const n = numbers.value.get(book)
  return n ? t('stories.kind.numbered', { n: toRoman(n) }) : t(`stories.kind.${book.kind}`)
}

async function load() {
  failed.value = false
  notFound.value = false
  loading.value = true
  try {
    const slug = encodeURIComponent(String(route.params.storySlug))
    const { data } = await api.get<ApiEnvelope<PublicStory>>(`/api/public/stories/${slug}`, {
      params: contentParams(contentLocale.value),
    })
    story.value = data.data
    document.title = `${data.data.title} · ${t('site.name')}`
  } catch (error) {
    story.value = null
    const status = (error as { response?: { status?: number } }).response?.status
    if (status === 404) notFound.value = true
    else failed.value = true
  } finally {
    loading.value = false
  }
}

watch(() => [route.params.storySlug, contentLocale.value], load, { immediate: true })
</script>

<style lang="scss">
.stories-page {
  max-width: 820px;
}

.book-description {
  white-space: pre-line;
}

.chapter-list {
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
  counter-reset: chapter;

  li {
    counter-increment: chapter;
    border-top: 1px solid var(--ca-border);
  }

  &__link {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 4px 16px;
    padding: 12px 4px;
    color: inherit;
    text-decoration: none;

    &::before {
      content: counter(chapter) '.';
      color: var(--ca-gold);
      font-weight: 700;
      min-width: 2ch;
      margin-right: 8px;
    }

    &:hover .chapter-list__title,
    &:focus-visible .chapter-list__title {
      color: var(--ca-primary);
      text-decoration: underline;
    }
  }

  &__title {
    flex: 1;
    font-weight: 600;
  }
}
</style>
