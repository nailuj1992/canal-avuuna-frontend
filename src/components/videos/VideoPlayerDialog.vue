<template>
  <!-- Reproductor de YouTube en modo "nocookie": sin cookies de seguimiento hasta que se reproduce. -->
  <q-dialog :model-value="video !== null" @update:model-value="(open) => !open && close()">
    <div v-if="video" class="player" :class="{ 'player--short': video.kind === 'SHORT' }">
      <div class="player__frame">
        <iframe
          v-if="embedUrl"
          :src="embedUrl"
          :title="video.title"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowfullscreen
          referrerpolicy="strict-origin-when-cross-origin"
        />
      </div>
      <div class="player__bar row items-center no-wrap q-gutter-sm">
        <div class="col text-weight-bold ellipsis">{{ video.title }}</div>
        <q-btn
          flat
          no-caps
          dense
          color="white"
          icon="open_in_new"
          :label="t('videos.watchOnYoutube')"
          :href="watchUrl"
          target="_blank"
          rel="noopener noreferrer"
        />
        <q-btn flat round dense color="white" icon="close" :aria-label="t('videos.close')" @click="close" />
      </div>
    </div>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Video } from 'src/types/youtube'
import { isVideoId } from './format'

const video = defineModel<Video | null>({ required: true })
const { t } = useI18n()

const embedUrl = computed(() =>
  video.value && isVideoId(video.value.id)
    ? `https://www.youtube-nocookie.com/embed/${video.value.id}?autoplay=1&rel=0`
    : null,
)
const watchUrl = computed(() =>
  video.value?.kind === 'SHORT'
    ? `https://www.youtube.com/shorts/${video.value.id}`
    : `https://www.youtube.com/watch?v=${video.value?.id}`,
)

function close() {
  video.value = null
}
</script>

<style lang="scss">
.player {
  width: min(960px, 94vw);
  background: #000;
  border-radius: 12px;
  overflow: hidden;
  color: #fff;

  &--short {
    width: min(400px, 94vw);
  }

  &__frame {
    position: relative;
    aspect-ratio: 16 / 9;

    iframe {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }
  }

  &--short &__frame {
    aspect-ratio: 9 / 16;
    max-height: 80vh;
  }

  &__bar {
    padding: 8px 12px;
  }
}
</style>
