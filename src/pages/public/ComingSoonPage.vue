<template>
  <!-- Marcador de las secciones que llegan en las fases 3 (enlaces), 4 (videos) y 5 (relatos). -->
  <q-page class="ca-page flex flex-center">
    <div class="ca-card q-pa-xl text-center" style="max-width: 520px; width: 100%">
      <q-icon :name="route.meta.icon ?? 'construction'" size="48px" class="text-gold" />
      <h1 class="text-h4 q-mt-md q-mb-sm">{{ route.meta.titleKey ? t(route.meta.titleKey) : '' }}</h1>
      <q-badge color="secondary" :label="t('comingSoon.badge')" />
      <p class="text-muted q-mt-md q-mb-none">{{ t('comingSoon.text') }}</p>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

const { t } = useI18n()
const route = useRoute()
</script>
