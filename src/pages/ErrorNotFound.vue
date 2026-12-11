<template>
  <q-page class="flex flex-center q-pa-md">
    <div class="text-center">
      <div class="text-gold" style="font-size: 5rem; font-weight: 800; line-height: 1">404</div>
      <h1 class="text-h5 q-mt-md q-mb-sm">{{ t('notFound.title') }}</h1>
      <p class="text-muted">{{ t('notFound.text') }}</p>
      <q-btn unelevated no-caps color="primary" to="/" :label="t('notFound.back')" />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>
