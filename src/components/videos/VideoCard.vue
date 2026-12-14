<template>
  <button type="button" class="video-card" :class="{ 'video-card--short': video.kind === 'SHORT' }" @click="emit('play', video)">
    <span class="video-card__thumb">
      <img v-if="video.thumbnailUrl" :src="video.thumbnailUrl" :alt="''" loading="lazy" />
      <q-icon v-else name="smart_display" size="40px" />
      <span v-if="video.durationSeconds > 0" class="video-card__duration">{{ formatDuration(video.durationSeconds) }}</span>
      <span class="video-card__play"><q-icon name="play_arrow" size="34px" /></span>
    </span>
    <span class="video-card__title">{{ video.title }}</span>
    <span class="video-card__meta">
      {{ formatDate(video.publishedAt) }}
      <template v-if="video.viewCount !== null"> · {{ t('videos.views', { count: formatCount(video.viewCount) }) }}</template>
    </span>
  </button>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { Video } from 'src/types/youtube'
import { formatCount, formatDate, formatDuration } from './format'

defineProps<{ video: Video }>()
const emit = defineEmits<{ play: [video: Video] }>()
const { t } = useI18n()
</script>
