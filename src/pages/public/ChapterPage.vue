<template>
  <q-page class="ca-page chapter-page">
    <div v-if="loading" class="column q-gutter-md">
      <q-skeleton type="text" width="40%" />
      <q-skeleton type="text" class="text-h3" />
      <q-skeleton v-for="n in 6" :key="n" type="text" />
    </div>

    <div v-else-if="notFound" class="text-center q-pa-xl">
      <h1 class="text-h5">{{ t('stories.notFound') }}</h1>
      <q-btn
        flat
        no-caps
        color="primary"
        icon="arrow_back"
        :label="t('stories.backToIndex')"
        :to="route.params.storySlug ? { name: 'story', params: { storySlug: route.params.storySlug } } : { name: 'stories' }"
      />
    </div>

    <q-banner v-else-if="failed" rounded class="bg-negative text-white" role="alert">
      {{ t('stories.loadError') }}
      <template #action><q-btn flat no-caps :label="t('common.retry')" @click="load" /></template>
    </q-banner>

    <article v-else-if="chapter" :lang="contentLocale">
      <header class="chapter-page__header">
        <router-link
          :to="{ name: 'story', params: { storySlug: chapter.story.slug } }"
          class="text-overline text-gold chapter-page__book"
        >
          {{ chapter.story.title }} · {{ chapter.book.title }}
        </router-link>
        <h1 class="chapter-page__title">{{ chapter.title }}</h1>
        <div class="text-caption text-muted">
          {{ formatDate(chapter.publishedAt, 'long') }} ·
          {{ t('stories.minutes', { n: readingMinutes(chapter.wordCount) }) }}
        </div>
        <q-btn flat dense no-caps size="sm" icon="share" class="q-mt-sm" :label="t('stories.share')" @click="share" />
        <!-- Idioma del TEXTO (no de la interfaz): solo si hay alguna adaptacion publicada. -->
        <div v-if="locales.length > 1" class="q-mt-sm">
          <q-btn-toggle
            :model-value="contentLocale"
            no-caps
            dense
            unelevated
            rounded
            size="sm"
            toggle-color="primary"
            :aria-label="t('adaptation.public.language')"
            :options="locales.map((l) => ({ value: l, label: t(`adaptation.public.${l}`), attrs: { lang: l } }))"
            @update:model-value="setLocale"
          />
        </div>
      </header>

      <q-banner v-if="chapter.adaptation" rounded dense class="ca-card q-mb-lg chapter-page__notice" role="note">
        <template #avatar><q-icon name="translate" color="primary" /></template>
        {{ t('adaptation.public.adaptedNotice') }}
        <div v-if="chapter.adaptation.outdated" class="text-caption q-mt-xs">
          <q-icon name="update" color="orange-9" /> {{ t('adaptation.public.outdatedNotice') }}
        </div>
        <template #action>
          <q-btn flat dense no-caps color="primary" :label="t('adaptation.public.readOriginal')" @click="setLocale('es')" />
        </template>
      </q-banner>

      <ChapterContent :content="chapter.content" />

      <nav class="chapter-nav" :aria-label="t('stories.navigation')">
        <router-link v-if="chapter.previous" :to="linkTo(chapter.previous)" class="chapter-nav__item ca-card" rel="prev">
          <span class="text-caption text-muted"><q-icon name="arrow_back" /> {{ t('stories.previous') }}</span>
          <span class="chapter-nav__title">{{ chapter.previous.title }}</span>
        </router-link>
        <span v-else />
        <router-link
          v-if="chapter.next"
          :to="linkTo(chapter.next)"
          class="chapter-nav__item chapter-nav__item--next ca-card"
          rel="next"
        >
          <span class="text-caption text-muted">{{ t('stories.next') }} <q-icon name="arrow_forward" /></span>
          <span class="chapter-nav__title">{{ chapter.next.title }}</span>
        </router-link>
      </nav>
    </article>
  </q-page>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { copyToClipboard, Notify } from 'quasar'
import { api, API_BASE_URL } from 'boot/axios'
import type { ApiEnvelope } from 'src/types/api'
import type { ChapterLink, PublicChapter } from 'src/types/story'
import { formatDate } from 'components/videos/format'
import ChapterContent from 'components/stories/ChapterContent.vue'
import { readingMinutes } from 'components/stories/story'
import { saveProgress } from 'components/stories/progress'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const chapter = ref<PublicChapter | null>(null)
const loading = ref(true)
const failed = ref(false)
const notFound = ref(false)

/** Idioma pedido del texto (?lang=en); el español original no lleva parametro. */
const requestedLocale = computed(() => {
  const lang = route.query.lang
  return typeof lang === 'string' && lang !== '' && lang !== 'es' ? lang : null
})
const contentLocale = computed(() => chapter.value?.locale ?? 'es')
const locales = computed(() => chapter.value?.availableLocales ?? ['es'])

const linkTo = (link: ChapterLink) => ({
  name: 'chapter',
  params: { storySlug: chapter.value!.story.slug, bookSlug: link.bookSlug, chapterSlug: link.slug },
  // Se mantiene el idioma elegido; si el siguiente no tiene adaptacion, se lee en español.
  query: requestedLocale.value ? { lang: requestedLocale.value } : {},
})

function setLocale(value: string) {
  void router.replace({ query: { ...route.query, lang: value === 'es' ? undefined : value } })
}

async function load() {
  loading.value = true
  failed.value = false
  notFound.value = false
  try {
    const story = encodeURIComponent(String(route.params.storySlug))
    const book = encodeURIComponent(String(route.params.bookSlug))
    const slug = encodeURIComponent(String(route.params.chapterSlug))
    const locale = requestedLocale.value
    const { data } = await api.get<ApiEnvelope<PublicChapter>>(`/api/public/stories/${story}/${book}/${slug}`, {
      params: locale ? { locale } : {},
    })
    chapter.value = data.data
    saveProgress(data.data.story.slug, {
      bookSlug: data.data.book.slug,
      chapterSlug: data.data.slug,
      title: data.data.title,
    })
    document.title = `${data.data.title} · ${data.data.story.title} · ${t('site.name')}`
    window.scrollTo({ top: 0 })
  } catch (error) {
    chapter.value = null
    const status = (error as { response?: { status?: number } }).response?.status
    if (status === 404 && requestedLocale.value) {
      // Sin adaptacion publicada en ese idioma: se lee el original (nunca un ingles inventado).
      setLocale('es')
      return
    }
    if (status === 404) notFound.value = true
    else failed.value = true
  } finally {
    loading.value = false
  }
}

/**
 * Comparte el enlace del back (/share/...), no el del front: los bots de Discord, X o WhatsApp no ejecutan
 * JavaScript, y esa pagina les da titulo, extracto e imagen antes de mandar a la persona aqui.
 */
async function share() {
  const c = chapter.value
  if (!c) return
  const url = `${API_BASE_URL}/share/${c.story.slug}/${c.book.slug}/${c.slug}`
  if (navigator.share) {
    try {
      await navigator.share({ title: `${c.title} · ${c.story.title}`, url })
      return
    } catch (error) {
      if ((error as { name?: string }).name === 'AbortError') return
    }
  }
  await copyToClipboard(url)
  Notify.create({ type: 'positive', message: t('stories.shareCopied') })
}

watch(() => [route.params.storySlug, route.params.bookSlug, route.params.chapterSlug, route.query.lang], load, {
  immediate: true,
})
</script>

<style lang="scss">
.chapter-page {
  max-width: 760px;

  &__header {
    text-align: center;
    margin: 16px 0 32px;
  }

  &__book {
    text-decoration: none;
  }

  &__notice {
    font-size: 0.9rem;
  }

  &__title {
    font-size: clamp(1.8rem, 5vw, 2.6rem);
    line-height: 1.15;
    margin: 8px 0 12px;
  }
}

.chapter-nav {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 48px;

  &__item {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 14px 16px;
    color: inherit;
    text-decoration: none;

    &:hover {
      border-color: var(--ca-primary);
    }
  }

  &__item--next {
    text-align: right;
    grid-column: 2;
  }

  &__title {
    font-weight: 600;
  }

  @media (max-width: 599px) {
    grid-template-columns: 1fr;

    &__item--next {
      grid-column: 1;
    }
  }
}
</style>
