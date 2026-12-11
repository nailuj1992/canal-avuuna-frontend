<template>
  <q-avatar
    :size="size"
    :style="{ background: info.color, color: iconTextColor(platform) }"
    :font-size="fontSize"
    aria-hidden="true"
  >
    <q-icon :name="info.icon" />
  </q-avatar>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Platform } from 'src/types/link'
import { iconTextColor, PLATFORMS } from './platforms'

const props = withDefaults(defineProps<{ platform: Platform; size?: string }>(), { size: '44px' })

const info = computed(() => PLATFORMS[props.platform] ?? PLATFORMS.OTHER)
const fontSize = computed(() => `calc(${props.size} * 0.5)`)
</script>
