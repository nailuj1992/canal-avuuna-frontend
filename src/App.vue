<template>
  <router-view />
</template>

<script setup lang="ts">
import { usePageTitle } from 'src/composables/usePageTitle'

usePageTitle()
</script>
