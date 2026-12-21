<template>
  <q-page class="ca-page stories-page">
    <header class="q-mb-lg">
      <div class="text-overline text-gold">{{ t('stories.listKicker') }}</div>
      <h1 class="text-h4 q-my-xs">{{ t('stories.title') }}</h1>
      <p class="text-muted q-mb-none">{{ t('stories.intro') }}</p>
    </header>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('stories.loadError') }}
      <template #action><q-btn flat no-caps :label="t('common.retry')" @click="load" /></template>
    </q-banner>

    <div v-if="loading" class="column q-gutter-md">
      <q-skeleton v-for="n in 2" :key="n" type="rect" height="140px" />
    </div>

    <div v-else-if="stories.length === 0 && !failed" class="ca-card q-pa-xl text-center text-muted">
      <q-icon name="auto_stories" size="40px" class="text-gold q-mb-sm" />
      <div>{{ t('stories.empty') }}</div>
    </div>

    <div v-else class="column q-gutter-md">
      <router-link
        v-for="story in stories"
        :key="story.slug"
        :to="{ name: 'story', params: { storySlug: story.slug } }"
        class="ca-card ca-section-card q-pa-lg story-card"
      >
        <div :lang="story.locale">
          <h2 class="text-h5 q-my-none">{{ story.title }}</h2>
          <p v-if="story.description" class="text-muted q-my-sm book-description">{{ story.description }}</p>
        </div>
        <div class="text-caption text-muted">
          {{ t('stories.bookCount', { n: story.bookCount }, story.bookCount) }} ·
          {{ t('stories.chapterCount', { n: story.chapterCount }, story.chapterCount) }}
          <template v-if="story.lastPublishedAt">
            · {{ t('stories.lastChapter', { date: formatDate(story.lastPublishedAt) }) }}
          </template>
        </div>
        <div class="text-gold text-weight-medium q-mt-sm">{{ t('stories.read') }} →</div>
      </router-link>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import type { ApiEnvelope } from 'src/types/api'
import type { PublicStorySummary } from 'src/types/story'
import { formatDate } from 'components/videos/format'
import { contentLocale, contentParams } from 'src/i18n/content'

const { t } = useI18n()
const stories = ref<PublicStorySummary[]>([])
const loading = ref(true)
const failed = ref(false)

async function load() {
  failed.value = false
  loading.value = true
  try {
    const { data } = await api.get<ApiEnvelope<PublicStorySummary[]>>('/api/public/stories', {
      params: contentParams(contentLocale.value),
    })
    stories.value = data.data
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

// Al cambiar el selector de idioma, los titulos y descripciones se vuelven a pedir en ese idioma.
watch(contentLocale, load, { immediate: true })
</script>

<style lang="scss">
.story-card {
  display: block;
  color: inherit;
  text-decoration: none;
}
</style>
