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

<style lang="scss">
.video-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &__thumb {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    aspect-ratio: 16 / 9;
    border-radius: 12px;
    overflow: hidden;
    background: var(--ca-card);
    border: 1px solid var(--ca-border);
    color: var(--ca-muted);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 0.2s ease;
    }
  }

  &--short &__thumb {
    aspect-ratio: 9 / 16;
  }

  &__duration {
    position: absolute;
    right: 6px;
    bottom: 6px;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.8);
    color: #fff;
    font-size: 0.75rem;
    font-weight: 600;
  }

  &__play {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.35);
    color: #fff;
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  &:hover &__thumb img,
  &:focus-visible &__thumb img {
    transform: scale(1.04);
  }

  &:hover &__play,
  &:focus-visible &__play {
    opacity: 1;
  }

  &:focus-visible {
    outline: 2px solid var(--ca-gold);
    outline-offset: 4px;
    border-radius: 12px;
  }

  &__title {
    font-weight: 700;
    line-height: 1.3;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  &__meta {
    color: var(--ca-muted);
    font-size: 0.85rem;
  }
}
</style>
