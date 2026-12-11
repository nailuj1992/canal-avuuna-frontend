<template>
  <!-- Selector ES | EN; la eleccion se recuerda en este navegador. -->
  <q-btn-toggle
    :model-value="locale"
    dense
    no-caps
    unelevated
    rounded
    class="language-switcher"
    toggle-color="primary"
    :options="options"
    :aria-label="t('language.label')"
    @update:model-value="onChange"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { chooseLocale } from 'src/i18n/locale'
import { isSupportedLocale } from 'src/i18n'

const { t, locale } = useI18n()

const options = computed(() => [
  { label: t('language.es'), value: 'es' },
  { label: t('language.en'), value: 'en' },
])

function onChange(value: string) {
  if (isSupportedLocale(value)) {
    void chooseLocale(value)
  }
}
</script>

<style lang="scss">
.language-switcher {
  border: 1px solid var(--ca-border);
}
</style>
