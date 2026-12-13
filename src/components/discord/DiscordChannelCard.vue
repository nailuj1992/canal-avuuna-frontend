<template>
  <div class="ca-card q-pa-lg q-mb-md">
    <div class="row items-start q-gutter-md no-wrap">
      <q-icon :name="icon" size="36px" :style="{ color }" />
      <div class="col">
        <div class="text-subtitle1 text-weight-bold">{{ t(`discord.purposes.${purpose}.title`) }}</div>
        <p class="text-muted q-mb-xs">{{ t(`discord.purposes.${purpose}.text`) }}</p>
        <div v-if="channel" class="text-caption">
          <q-icon name="tag" size="16px" />
          <span class="text-weight-medium">
            {{ channel.webhookName ? t('discord.webhook', { name: channel.webhookName }) : channel.channelId }}
          </span>
          <span class="text-muted"> · {{ t('discord.connectedAt', { date: formatDateTime(channel.connectedAt) }) }} · </span>
          <a :href="channel.channelUrl" target="_blank" rel="noopener noreferrer">{{ t('discord.openChannel') }}</a>
        </div>
        <div v-else class="text-caption text-muted">
          <q-icon name="link_off" size="16px" /> {{ t('discord.notConnected') }}
        </div>
      </div>
    </div>

    <q-banner v-if="channel?.lastError" rounded class="bg-red-1 text-red-10 q-mt-md" role="alert">
      <template #avatar><q-icon name="error_outline" /></template>
      <span style="word-break: break-word">
        {{ t('discord.lastError', { date: formatDateTime(channel.lastErrorAt ?? ''), error: channel.lastError }) }}
      </span>
    </q-banner>

    <div class="row q-gutter-sm q-mt-md">
      <q-btn
        v-if="!channel"
        unelevated
        no-caps
        color="primary"
        :icon="fabDiscord"
        :label="t('discord.connect')"
        :disable="!configured || !!busy"
        @click="emit('connect')"
      />
      <template v-else>
        <q-btn
          outline
          no-caps
          color="primary"
          icon="send"
          :label="t('discord.test')"
          :loading="busy === 'test'"
          :disable="!!busy"
          @click="emit('test')"
        />
        <q-btn
          flat
          no-caps
          color="primary"
          icon="swap_horiz"
          :label="t('discord.change')"
          :disable="!configured || !!busy"
          @click="emit('connect')"
        />
        <q-space />
        <q-btn
          flat
          no-caps
          color="negative"
          icon="link_off"
          :label="t('discord.disconnect')"
          :loading="busy === 'disconnect'"
          :disable="!!busy"
          @click="emit('disconnect')"
        />
      </template>
    </div>

    <slot />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { fabDiscord, fabTwitch, fabYoutube } from '@quasar/extras/fontawesome-v6'
import type { DiscordChannel, DiscordPurpose } from 'src/types/discord'
import { formatDateTime } from 'components/videos/format'

const props = defineProps<{
  purpose: DiscordPurpose
  channel: DiscordChannel | null
  /** Hay aplicacion de Discord en el back. */
  configured: boolean
  busy: 'test' | 'disconnect' | null
}>()
const emit = defineEmits<{ connect: []; test: []; disconnect: [] }>()
const { t } = useI18n()

const VISUALS: Record<DiscordPurpose, { icon: string; color: string }> = {
  CHAPTERS: { icon: 'menu_book', color: 'var(--q-primary)' },
  YOUTUBE: { icon: fabYoutube, color: '#ff0033' },
  LIVE: { icon: fabTwitch, color: '#9146ff' },
}
const icon = computed(() => VISUALS[props.purpose].icon)
const color = computed(() => VISUALS[props.purpose].color)
</script>
