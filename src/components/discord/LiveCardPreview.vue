<template>
  <!--
    Como se ve en Discord la tarjeta de un directo (la arma el back: DiscordCard de TwitchLive). Con los datos de ejemplo;
    la foto y la captura son marcadores: las reales llegan de Twitch al anunciar.
  -->
  <div class="live-card">
    <div class="live-card__embed">
      <div class="live-card__author">
        <span class="live-card__avatar"><q-icon :name="fabTwitch" size="12px" /></span>
        {{ t('discord.messages.cardAuthor', { channel: sample.canal }) }}
      </div>
      <div class="live-card__title">{{ sample.titulo }}</div>
      <div class="row q-col-gutter-md q-mt-xs">
        <div v-if="sample.juego" class="col-auto">
          <div class="live-card__field">{{ t('discord.messages.cardCategory') }}</div>
          <div>{{ sample.juego }}</div>
        </div>
        <div class="col-auto">
          <div class="live-card__field">{{ t('discord.messages.cardViewers') }}</div>
          <div>0</div>
        </div>
      </div>
      <div class="live-card__image"><q-icon name="live_tv" size="32px" /></div>
      <div class="live-card__footer">Twitch</div>
    </div>
    <div class="live-card__button">
      {{ t('discord.messages.cardButton') }} <q-icon name="open_in_new" size="14px" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { fabTwitch } from '@quasar/extras/fontawesome-v6'

defineProps<{ sample: Record<string, string> }>()
const { t } = useI18n()
</script>

<style scoped lang="scss">
.live-card__embed {
  max-width: 420px;
  background: #2b2d31;
  border-left: 4px solid #9146ff;
  border-radius: 4px;
  padding: 10px 14px 12px;
  font-size: 0.85rem;
  color: #dbdee1;
}

.live-card__author {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  color: #f2f3f5;
}

.live-card__avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #9146ff;
  color: #fff;
}

.live-card__title {
  margin-top: 6px;
  color: #00a8fc;
  font-weight: 600;
  font-size: 0.95rem;
}

.live-card__field {
  font-weight: 700;
  color: #f2f3f5;
}

.live-card__image {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 16 / 9;
  margin-top: 10px;
  border-radius: 4px;
  background: linear-gradient(135deg, #1f1f23, #3a2a5c);
  color: rgba(255, 255, 255, 0.5);
}

.live-card__footer {
  margin-top: 8px;
  font-size: 0.75rem;
}

.live-card__button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  padding: 4px 12px;
  border-radius: 4px;
  background: #4e5058;
  color: #fff;
  font-weight: 500;
  font-size: 0.85rem;
}
</style>
