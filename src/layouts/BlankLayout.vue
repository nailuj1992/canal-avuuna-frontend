<template>
  <!-- Sin menu: login del panel y 404. Tema e idioma flotan en la esquina. -->
  <q-layout view="hHh lpR fff">
    <q-page-container>
      <div class="row items-center no-wrap q-pa-md">
        <BrandLink />
        <q-space />
        <ThemeToggle class="q-mr-sm" />
        <LanguageSwitcher />
      </div>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import BrandLink from 'components/BrandLink.vue'
import LanguageSwitcher from 'components/LanguageSwitcher.vue'
import ThemeToggle from 'components/ThemeToggle.vue'
</script>
