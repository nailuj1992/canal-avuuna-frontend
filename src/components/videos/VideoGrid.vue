<template>
  <div class="video-grid" :class="{ 'video-grid--shorts': shorts }">
    <VideoCard v-for="video in videos" :key="video.id" :video="video" @play="open" />
  </div>
  <VideoPlayerDialog v-model="playing" />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Video } from 'src/types/youtube'
import VideoCard from './VideoCard.vue'
import VideoPlayerDialog from './VideoPlayerDialog.vue'

defineProps<{ videos: Video[]; shorts?: boolean }>()

const playing = ref<Video | null>(null)
function open(video: Video) {
  playing.value = video
}
</script>
