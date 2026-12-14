<template>
  <!-- Reproductor de clips de Twitch (mismo marco que el de YouTube: clases player). -->
  <q-dialog :model-value="clip !== null" @update:model-value="(open) => !open && close()">
    <div v-if="clip" class="player">
      <div class="player__frame">
        <iframe
          v-if="embedUrl"
          :src="embedUrl"
          :title="clip.title"
          allow="autoplay; fullscreen"
          allowfullscreen
          referrerpolicy="strict-origin-when-cross-origin"
        />
      </div>
      <div class="player__bar row items-center no-wrap q-gutter-sm">
        <div class="col text-weight-bold ellipsis">{{ clip.title }}</div>
        <q-btn
          flat
          no-caps
          dense
          color="white"
          icon="open_in_new"
          :label="t('clips.watchOnTwitch')"
          :href="clip.url"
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
import { clipEmbedUrl, type Clip } from 'src/types/clips'

const clip = defineModel<Clip | null>({ required: true })
const { t } = useI18n()

const embedUrl = computed(() => (clip.value ? clipEmbedUrl(clip.value.id) : null))

function close() {
  clip.value = null
}
</script>
