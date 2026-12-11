<template>
  <router-link :to="`/videos/playlist/${playlist.id}`" class="playlist-card">
    <span class="playlist-card__thumb">
      <img v-if="playlist.thumbnailUrl" :src="playlist.thumbnailUrl" alt="" loading="lazy" />
      <q-icon v-else name="playlist_play" size="40px" />
      <span class="playlist-card__count">
        <q-icon name="playlist_play" size="18px" />
        {{ t('videos.videoCount', { count: playlist.videoCount }, playlist.videoCount) }}
      </span>
    </span>
    <span class="playlist-card__title">{{ playlist.title }}</span>
  </router-link>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { PlaylistInfo } from 'src/types/youtube'

defineProps<{ playlist: PlaylistInfo }>()
const { t } = useI18n()
</script>

<style lang="scss">
.playlist-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: inherit;
  text-decoration: none;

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
    // "Pila" de videos detras de la miniatura
    box-shadow: 6px -6px 0 -1px color-mix(in srgb, var(--ca-primary) 35%, transparent);

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  &__count {
    position: absolute;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px;
    background: rgba(0, 0, 0, 0.8);
    color: #fff;
    font-size: 0.8rem;
    font-weight: 600;
    border-top-left-radius: 8px;
  }

  &__title {
    font-weight: 700;
  }

  &:hover &__title,
  &:focus-visible &__title {
    color: var(--ca-gold);
  }
}
</style>
