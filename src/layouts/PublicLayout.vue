<template>
  <q-layout view="hHh lpR fff">
    <q-header class="app-header">
      <q-toolbar class="q-px-md">
        <q-btn
          class="lt-sm q-mr-xs"
          flat
          round
          dense
          icon="menu"
          :aria-label="t('nav.menu')"
          @click="drawer = !drawer"
        />
        <BrandLink />
        <q-space />
        <nav class="gt-xs row items-center q-gutter-x-xs q-mr-md" :aria-label="t('nav.menu')">
          <!-- Se marca por prefijo de ruta (los capitulos y playlists no son hijas anidadas de su seccion). -->
          <router-link
            v-for="item in sections"
            :key="item.to"
            :to="item.to"
            class="app-nav-link"
            active-class=""
            exact-active-class=""
            :class="{ 'router-link-active': isCurrent(item.to) }"
          >
            {{ t(item.label) }}
          </router-link>
        </nav>
        <ThemeToggle class="q-mr-sm" />
        <LanguageSwitcher />
      </q-toolbar>
    </q-header>

    <q-drawer v-model="drawer" overlay behavior="mobile" side="left" bordered>
      <q-list padding>
        <q-item v-for="item in sections" :key="item.to" clickable :to="item.to" exact @click="drawer = false">
          <q-item-section avatar><q-icon :name="item.icon" /></q-item-section>
          <q-item-section>{{ t(item.label) }}</q-item-section>
        </q-item>
      </q-list>
    </q-drawer>

    <q-page-container>
      <router-view />
      <ScrollTopButton />
    </q-page-container>

    <q-footer class="app-footer bg-transparent">
      <div class="ca-page q-py-md text-center">
        <div>© {{ year }} {{ t('site.name') }}</div>
        <div class="q-mt-xs">{{ t('footer.fanContent') }}</div>
      </div>
    </q-footer>
  </q-layout>
</template>

<script setup lang="ts">
import ScrollTopButton from 'components/ScrollTopButton.vue'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { fabTwitch } from '@quasar/extras/fontawesome-v6'
import BrandLink from 'components/BrandLink.vue'
import LanguageSwitcher from 'components/LanguageSwitcher.vue'
import ThemeToggle from 'components/ThemeToggle.vue'

const { t } = useI18n()
const route = useRoute()
const drawer = ref(false)
const year = new Date().getFullYear()

// Los enlaces estan en la portada; /enlaces sigue existiendo para quien la tenga guardada.
const sections = [
  { to: '/', label: 'nav.home', icon: 'home' },
  { to: '/videos', label: 'nav.videos', icon: 'smart_display' },
  { to: '/clips', label: 'nav.clips', icon: fabTwitch },
  { to: '/relatos', label: 'nav.stories', icon: 'auto_stories' },
]

/** "/" solo en la portada; el resto tambien en sus subpaginas (/relatos/libro/capitulo, /videos/playlist/...). */
const isCurrent = (to: string) =>
  to === '/' ? route.path === '/' : route.path === to || route.path.startsWith(`${to}/`)
</script>
