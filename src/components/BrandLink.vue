<template>
  <router-link :to="to" class="app-brand">
    <img src="/logo-96.webp" alt="" width="32" height="32" />
    <span>{{ t('site.name') }}</span>
  </router-link>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

withDefaults(defineProps<{ to?: string }>(), { to: '/' })

const { t } = useI18n()
</script>
