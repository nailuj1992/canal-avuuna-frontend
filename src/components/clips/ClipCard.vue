<template>
  <!-- Mismo aspecto que las tarjetas de video (clases video-card). -->
  <button type="button" class="video-card clip-card" :class="{ 'clip-card--hidden': clip.hidden && showHidden }" @click="emit('play', clip)">
    <span class="video-card__thumb">
      <img v-if="clip.thumbnailUrl" :src="clip.thumbnailUrl" alt="" loading="lazy" />
      <q-icon v-else :name="fabTwitch" size="40px" />
      <span v-if="clip.durationSeconds > 0" class="video-card__duration">{{ formatDuration(clip.durationSeconds) }}</span>
      <span class="video-card__play"><q-icon name="play_arrow" size="34px" /></span>
    </span>
    <span class="video-card__title">{{ clip.title || t('clips.untitled') }}</span>
    <span class="video-card__meta">
      {{ t('clips.views', { count: formatCount(clip.viewCount) }) }} · {{ formatDate(clip.createdAt) }}
      <template v-if="clip.creatorName"><br />{{ t('clips.clippedBy', { name: clip.creatorName }) }}</template>
    </span>
  </button>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { fabTwitch } from '@quasar/extras/fontawesome-v6'
import type { Clip } from 'src/types/clips'
import { formatCount, formatDate, formatDuration } from 'components/videos/format'

withDefaults(defineProps<{ clip: Clip; showHidden?: boolean }>(), { showHidden: false })
const emit = defineEmits<{ play: [clip: Clip] }>()
const { t } = useI18n()
</script>

<style lang="scss">
.clip-card--hidden .video-card__thumb {
  opacity: 0.45;
}
</style>
