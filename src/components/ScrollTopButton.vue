<template>
  <!-- Aparece al bajar en cualquier pagina y lleva arriba del todo (con animacion). Dentro de q-page-container. -->
  <q-page-scroller position="bottom-right" :scroll-offset="400" :offset="[18, 18]" :duration="300">
    <q-btn
      fab-mini
      unelevated
      color="primary"
      icon="keyboard_arrow_up"
      class="scroll-top-button"
      :aria-label="t('common.scrollTop')"
    >
      <q-tooltip anchor="center left" self="center right">{{ t('common.scrollTop') }}</q-tooltip>
    </q-btn>
  </q-page-scroller>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<style lang="scss">
.scroll-top-button {
  z-index: 2000;
}

@media print {
  .scroll-top-button {
    display: none;
  }
}
</style>
