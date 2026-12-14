<template>
  <router-view />
  <Analytics :before-send="skipAdmin" />
</template>

<script setup lang="ts">
import { Analytics, type BeforeSendEvent } from '@vercel/analytics/vue'
import { usePageTitle } from 'src/composables/usePageTitle'

usePageTitle()

/** Vercel Web Analytics (sin cookies): solo cuenta las visitas al sitio publico, no las del panel. */
function skipAdmin(event: BeforeSendEvent): BeforeSendEvent | null {
  return new URL(event.url).pathname.startsWith('/admin') ? null : event
}
</script>
