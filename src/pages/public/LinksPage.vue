<template>
  <q-page class="ca-page links-page-wrap">
    <header class="text-center q-mb-lg">
      <h1 class="text-h4 q-mb-sm">{{ t('links.title') }}</h1>
      <p class="text-muted q-mb-none">{{ t('links.subtitle') }}</p>
    </header>
    <LinksList />
  </q-page>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import LinksList from 'components/links/LinksList.vue'

const { t } = useI18n()
</script>

<style lang="scss">
.links-page-wrap {
  max-width: 620px;
}
</style>
